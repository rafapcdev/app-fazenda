// ============================================================================
// Integrações de APIs Públicas (100% gratuitas, sem API Key, Offline-Safe)
// 1. ViaCEP            -> Auto-preenchimento de endereço por CEP
// 2. BrasilAPI CNPJ    -> Auto-preenchimento de clientes PJ / fornecedores
// 3. AwesomeAPI + BCB  -> Dólar (USD), Euro (EUR), SELIC, CDI e IPCA
// 4. Open-Meteo        -> Clima em tempo real + ITU (Índice de Estresse Térmico)
// ============================================================================

export interface ViaCepAddress {
  cep: string;
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
  formatted: string;
}

export interface CnpjCompanyInfo {
  cnpj: string;
  nomeFantasia: string;
  razaoSocial: string;
  cidade: string;
  uf: string;
  telefone: string;
  email: string;
}

export interface FinancialMarketSnapshot {
  usdBrl: number;
  usdVarPct: number;
  eurBrl: number;
  eurVarPct: number;
  selicPct: number;
  cdiPct: number;
  ipcaPct: number;
  updatedAt: string;
  source: "live" | "fallback";
}

export interface WeatherThermalSnapshot {
  city: string;
  temperatureC: number;
  humidityPct: number;
  rainMm: number;
  windKmh: number;
  itu: number;
  thermalStatus: "conforto" | "alerta" | "estresse";
  thermalLabel: string;
  thermalAdvice: string;
  source: "live" | "fallback";
}

const memoryCache = new Map<string, { expiresAt: number; data: unknown }>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  memoryCache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<any> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller?.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function cleanDigits(value: string): string {
  return String(value || "").replace(/\D+/g, "");
}

export function formatCep(value: string): string {
  const d = cleanDigits(value).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

// ============================================================================
// 1. VIACEP (Auto-preenchimento de Endereço)
// ============================================================================

export async function lookupViaCep(rawCep: string): Promise<ViaCepAddress> {
  const digits = cleanDigits(rawCep);
  if (digits.length !== 8) {
    throw new Error("Informe um CEP válido com 8 dígitos.");
  }

  const cacheKey = `viacep:${digits}`;
  const cached = getCached<ViaCepAddress>(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(`https://viacep.com.br/ws/${digits}/json/`);
  if (!data || data.erro) {
    throw new Error("CEP não encontrado na base do ViaCEP.");
  }

  const parts = [
    data.logradouro,
    data.bairro,
    data.localidade && data.uf ? `${data.localidade} - ${data.uf}` : data.localidade,
  ].filter(Boolean);

  const result: ViaCepAddress = {
    cep: formatCep(digits),
    logradouro: String(data.logradouro || ""),
    bairro: String(data.bairro || ""),
    cidade: String(data.localidade || ""),
    uf: String(data.uf || ""),
    formatted: parts.join(", "),
  };

  setCached(cacheKey, result, 1000 * 60 * 60); // 1 hora
  return result;
}

// ============================================================================
// 2. BRASILAPI CNPJ (Clientes PJ / Fornecedores no Mini-CRM)
// ============================================================================

export async function lookupCnpj(rawCnpj: string): Promise<CnpjCompanyInfo> {
  const digits = cleanDigits(rawCnpj);
  if (digits.length !== 14) {
    throw new Error("Informe um CNPJ válido com 14 dígitos.");
  }

  const cacheKey = `cnpj:${digits}`;
  const cached = getCached<CnpjCompanyInfo>(cacheKey);
  if (cached) return cached;

  const data = await fetchJsonWithTimeout(`https://brasilapi.com.br/api/cnpj/v1/${digits}`);
  const result: CnpjCompanyInfo = {
    cnpj: digits,
    nomeFantasia: String(data?.nome_fantasia || data?.razao_social || "").trim(),
    razaoSocial: String(data?.razao_social || "").trim(),
    cidade: String(data?.municipio || "").trim(),
    uf: String(data?.uf || "").trim(),
    telefone: String(data?.ddd_telefone_1 || "").trim(),
    email: String(data?.email || "").trim(),
  };

  setCached(cacheKey, result, 1000 * 60 * 60);
  return result;
}

// ============================================================================
// 3. FINANÇAS & MERCADO (AwesomeAPI USD/EUR + BrasilAPI SELIC/CDI/IPCA)
// ============================================================================

export async function fetchFinancialMarketSnapshot(): Promise<FinancialMarketSnapshot> {
  const cacheKey = "finance:market";
  const cached = getCached<FinancialMarketSnapshot>(cacheKey);
  if (cached) return cached;

  let usdBrl = 5.8;
  let usdVarPct = 0;
  let eurBrl = 6.2;
  let eurVarPct = 0;
  let selicPct = 13.25;
  let cdiPct = 13.15;
  let ipcaPct = 4.8;
  let liveHits = 0;

  const [fxRes, ratesRes] = await Promise.allSettled([
    fetchJsonWithTimeout("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL"),
    fetchJsonWithTimeout("https://brasilapi.com.br/api/taxas/v1"),
  ]);

  if (fxRes.status === "fulfilled" && fxRes.value) {
    const usd = fxRes.value.USDBRL;
    const eur = fxRes.value.EURBRL;
    if (usd?.bid) {
      usdBrl = Number(parseFloat(usd.bid).toFixed(2));
      usdVarPct = Number(parseFloat(usd.pctChange || "0").toFixed(2));
      liveHits += 1;
    }
    if (eur?.bid) {
      eurBrl = Number(parseFloat(eur.bid).toFixed(2));
      eurVarPct = Number(parseFloat(eur.pctChange || "0").toFixed(2));
      liveHits += 1;
    }
  }

  if (ratesRes.status === "fulfilled" && Array.isArray(ratesRes.value)) {
    const findRate = (name: string) =>
      ratesRes.value.find((r: any) => String(r?.nome || "").toUpperCase() === name)?.valor;
    const s = findRate("SELIC");
    const c = findRate("CDI");
    const i = findRate("IPCA");
    if (typeof s === "number") {
      selicPct = Number(s.toFixed(2));
      liveHits += 1;
    }
    if (typeof c === "number") cdiPct = Number(c.toFixed(2));
    if (typeof i === "number") ipcaPct = Number(i.toFixed(2));
  }

  const snapshot: FinancialMarketSnapshot = {
    usdBrl,
    usdVarPct,
    eurBrl,
    eurVarPct,
    selicPct,
    cdiPct,
    ipcaPct,
    updatedAt: new Date().toISOString(),
    source: liveHits > 0 ? "live" : "fallback",
  };

  setCached(cacheKey, snapshot, 1000 * 60 * 10); // 10 min
  return snapshot;
}

/**
 * Calcula conversão de patrimônio/receita para USD e compara lucro anual com rendimento CDI.
 */
export function calculateFinanceBenchmarks(params: {
  patrimonioBrl: number;
  lucroMensalBrl: number;
  market: FinancialMarketSnapshot;
}) {
  const usdBrl = params.market.usdBrl > 0 ? params.market.usdBrl : 5.8;
  const patrimonioUsd = Number((Math.max(0, params.patrimonioBrl) / usdBrl).toFixed(2));
  const cdiMensalPct = Number((params.market.cdiPct / 12).toFixed(2));
  const rendimentoCdiMensalBrl = Number(
    ((Math.max(0, params.patrimonioBrl) * (cdiMensalPct / 100))).toFixed(2)
  );
  const superaCdi = params.lucroMensalBrl >= rendimentoCdiMensalBrl;

  return {
    patrimonioUsd,
    cdiMensalPct,
    rendimentoCdiMensalBrl,
    superaCdi,
  };
}

// ============================================================================
// 4. CLIMA & ESTRESSE TÉRMICO ANIMAL (Open-Meteo + Fórmula ITU / THI)
// ============================================================================

/**
 * Calcula o Índice de Temperatura e Umidade (ITU / THI — Thom / NRC):
 *   ITU = 0.8 * T + (UR / 100) * (T - 14.4) + 46.4
 * Limiares zootécnicos: < 72 Conforto | 72–78,9 Alerta | >= 79 Estresse Térmico
 */
export function calculateITU(tempC: number, humidityPct: number): {
  itu: number;
  thermalStatus: "conforto" | "alerta" | "estresse";
  thermalLabel: string;
  thermalAdvice: string;
} {
  const ur = Math.max(0, Math.min(100, humidityPct));
  const itu = Number((0.8 * tempC + (ur / 100) * (tempC - 14.4) + 46.4).toFixed(1));

  if (itu >= 79) {
    return {
      itu,
      thermalStatus: "estresse",
      thermalLabel: "Estresse Térmico Alto",
      thermalAdvice:
        "Reforce sombra, ventilação e água fresca; risco de queda em leite, ovos e fertilidade (especialmente coelhos e aves).",
    };
  }
  if (itu >= 72) {
    return {
      itu,
      thermalStatus: "alerta",
      thermalLabel: "Alerta Térmico Leve",
      thermalAdvice:
        "Evite manejo pesado nas horas mais quentes (11h–15h) e verifique bebedouros.",
    };
  }
  return {
    itu,
    thermalStatus: "conforto",
    thermalLabel: "Conforto Térmico Ideal",
    thermalAdvice: "Condição climática favorável para manejo, postura, lactação e reprodução.",
  };
}

export async function fetchWeatherForCity(cityName: string): Promise<WeatherThermalSnapshot> {
  const cleanCity = String(cityName || "São Paulo").split(",")[0].split("-")[0].trim() || "São Paulo";
  const cacheKey = `weather:${cleanCity.toLowerCase()}`;
  const cached = getCached<WeatherThermalSnapshot>(cacheKey);
  if (cached) return cached;

  try {
    const geo = await fetchJsonWithTimeout(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=pt&format=json`
    );
    const place = geo?.results?.[0];
    const lat = place?.latitude ?? -23.5505;
    const lon = place?.longitude ?? -46.6333;
    const resolvedName = place?.name ? `${place.name}${place.admin1 ? ` - ${place.admin1}` : ""}` : cleanCity;

    const forecast = await fetchJsonWithTimeout(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,rain,wind_speed_10m&timezone=auto`
    );

    const cur = forecast?.current || {};
    const tempC = Number(cur.temperature_2m ?? 25);
    const hum = Number(cur.relative_humidity_2m ?? 60);
    const rainMm = Number(cur.rain ?? 0);
    const windKmh = Number(cur.wind_speed_10m ?? 8);
    const thermal = calculateITU(tempC, hum);

    const snapshot: WeatherThermalSnapshot = {
      city: resolvedName,
      temperatureC: Number(tempC.toFixed(1)),
      humidityPct: Math.round(hum),
      rainMm: Number(rainMm.toFixed(1)),
      windKmh: Number(windKmh.toFixed(1)),
      ...thermal,
      source: "live",
    };

    setCached(cacheKey, snapshot, 1000 * 60 * 15); // 15 min
    return snapshot;
  } catch {
    const fallbackThermal = calculateITU(25, 60);
    return {
      city: cleanCity,
      temperatureC: 25,
      humidityPct: 60,
      rainMm: 0,
      windKmh: 8,
      ...fallbackThermal,
      source: "fallback",
    };
  }
}

export interface LivestockQuotesSnapshot {
  boiArrobaBrl: number;
  vacaArrobaBrl: number;
  milhoSaca60KgBrl: number;
  sojaSaca60KgBrl: number;
  leiteLitroBrl: number;
  ovosDuziaBrl: number;
  suinoKgVivoBrl: number;
  frangoKgVivoBrl: number;
  boiArrobaUsd: number;
}

/**
 * Monta referências de mercado voltadas à criação animal (Boi/Vaca @, Milho, Soja,
 * Leite, Ovos, Suíno e Frango), integradas ao valor da @ da propriedade e ao câmbio USD.
 */
export function buildLivestockQuotes(params: {
  market: FinancialMarketSnapshot;
  customArrobaBrl?: number;
}): LivestockQuotesSnapshot {
  const usd = params.market.usdBrl > 0 ? params.market.usdBrl : 5.8;
  const fxFactor = usd / 5.8; // ajusta referência de commodities dolarizadas (milho/soja)
  const boiArrobaBrl = Number(
    (params.customArrobaBrl && params.customArrobaBrl > 0 ? params.customArrobaBrl : 320).toFixed(2)
  );
  const vacaArrobaBrl = Number((boiArrobaBrl * 0.92).toFixed(2));
  const milhoSaca60KgBrl = Number((72.0 * fxFactor).toFixed(2));
  const sojaSaca60KgBrl = Number((134.0 * fxFactor).toFixed(2));
  const leiteLitroBrl = 2.65;
  const ovosDuziaBrl = 14.5;
  const suinoKgVivoBrl = 8.4;
  const frangoKgVivoBrl = 5.9;
  const boiArrobaUsd = Number((boiArrobaBrl / usd).toFixed(2));

  return {
    boiArrobaBrl,
    vacaArrobaBrl,
    milhoSaca60KgBrl,
    sojaSaca60KgBrl,
    leiteLitroBrl,
    ovosDuziaBrl,
    suinoKgVivoBrl,
    frangoKgVivoBrl,
    boiArrobaUsd,
  };
}

export function clearExternalApiCache(): void {
  memoryCache.clear();
}
