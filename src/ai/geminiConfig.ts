export type GeminiModelId = string;

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export const GEMINI_FALLBACK_MODELS: string[] = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
];

export interface GeminiHybridConfig {
  apiKey: string;
  model: GeminiModelId;
  enabled: boolean;
  source: "app" | "env" | "none";
}

export interface GeminiTestResult {
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
}

const STORAGE_KEY = "@farmcare_gemini_hybrid_v1";

export const GEMINI_MODELS: Array<{
  id: string;
  label: string;
  description: string;
}> = [
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash (Recomendado)",
    description: "Modelo principal do Google AI Studio para chat veterinário, RAG híbrido e foto/vídeo.",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Ultra Rápido)",
    description: "Respostas quase instantâneas e excelente para conexões móveis ou consultas rápidas.",
  },
  {
    id: "gemini-flash-latest",
    label: "Gemini Flash Latest (Automático)",
    description: "Aponta automaticamente para a versão Flash mais recente disponível na sua chave.",
  },
];

let runtimeAppKey = "";
let runtimeModel = "";
let runtimeEnabled = true;

function getNativeAsyncStorage(): {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
} | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("@react-native-async-storage/async-storage");
    const store = mod?.default || mod;
    if (store && typeof store.getItem === "function" && typeof store.setItem === "function") {
      return store;
    }
    return null;
  } catch {
    return null;
  }
}

async function readPersistedRaw(key: string): Promise<string | null> {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // fallback para AsyncStorage
  }
  const nativeStore = getNativeAsyncStorage();
  if (!nativeStore) return null;
  try {
    return await nativeStore.getItem(key);
  } catch {
    return null;
  }
}

async function writePersistedRaw(key: string, value: string): Promise<void> {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // fallback para AsyncStorage
  }
  const nativeStore = getNativeAsyncStorage();
  if (!nativeStore) return;
  try {
    await nativeStore.setItem(key, value);
  } catch {
    // Mantém em memória
  }
}

function getEnvApiKey(): string {
  if (typeof process === "undefined") return "";
  return String(process.env?.EXPO_PUBLIC_GEMINI_API_KEY || "").trim();
}

function getEnvModel(): string {
  if (typeof process === "undefined") return DEFAULT_GEMINI_MODEL;
  const raw = String(process.env?.EXPO_PUBLIC_GEMINI_MODEL || "").trim();
  return raw || DEFAULT_GEMINI_MODEL;
}

/**
 * Retorna a configuração efetiva atual do Modo Híbrido Gemini (síncrono).
 * Prioridade da chave: chave salva no app > variável EXPO_PUBLIC_GEMINI_API_KEY (.env).
 */
export function getGeminiConfig(): GeminiHybridConfig {
  const envKey = getEnvApiKey();
  const effectiveKey = runtimeAppKey || envKey;
  const source: GeminiHybridConfig["source"] = runtimeAppKey
    ? "app"
    : envKey
      ? "env"
      : "none";

  return {
    apiKey: effectiveKey,
    model: runtimeModel || getEnvModel(),
    enabled: runtimeEnabled,
    source,
  };
}

/**
 * Carrega a configuração salva localmente (Web localStorage / AsyncStorage).
 * Migra automaticamente o antigo default `gemini-2.5-flash` para `gemini-3.8-flash`.
 */
export async function hydrateGeminiConfig(): Promise<GeminiHybridConfig> {
  try {
    const raw = await readPersistedRaw(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.apiKey === "string") {
        runtimeAppKey = parsed.apiKey.trim();
      }
      if (typeof parsed.model === "string" && parsed.model.trim()) {
        const savedModel = parsed.model.trim();
        runtimeModel =
          savedModel === "gemini-2.5-flash" || savedModel === "gemini-2.5-flash-lite"
            ? DEFAULT_GEMINI_MODEL
            : savedModel;
      }
      if (typeof parsed.enabled === "boolean") {
        runtimeEnabled = parsed.enabled;
      }
    }
  } catch {
    // Offline ou storage indisponível — usa fallback de memória/.env
  }
  return getGeminiConfig();
}

/**
 * Salva a configuração do Modo Híbrido Gemini localmente e aplica imediatamente.
 */
export async function saveGeminiConfig(input: {
  apiKey?: string;
  model?: GeminiModelId;
  enabled?: boolean;
}): Promise<GeminiHybridConfig> {
  if (typeof input.apiKey === "string") {
    runtimeAppKey = input.apiKey.trim();
  }
  if (typeof input.model === "string" && input.model.trim()) {
    runtimeModel = input.model.trim();
  }
  if (typeof input.enabled === "boolean") {
    runtimeEnabled = input.enabled;
  }

  await writePersistedRaw(
    STORAGE_KEY,
    JSON.stringify({
      apiKey: runtimeAppKey,
      model: runtimeModel || getEnvModel(),
      enabled: runtimeEnabled,
    })
  );
  return getGeminiConfig();
}

/**
 * Remove a chave salva no app (volta para .env se existir ou para RAG Local).
 */
export async function clearGeminiAppKey(): Promise<GeminiHybridConfig> {
  runtimeAppKey = "";
  await writePersistedRaw(
    STORAGE_KEY,
    JSON.stringify({
      apiKey: "",
      model: runtimeModel || getEnvModel(),
      enabled: runtimeEnabled,
    })
  );
  return getGeminiConfig();
}

/**
 * Apenas para limpeza determinística em testes automatizados.
 */
export function resetGeminiConfigForTests(): void {
  runtimeAppKey = "";
  runtimeModel = "";
  runtimeEnabled = true;
}

function isModelUnavailableError(status: number, detail: string): boolean {
  const lower = detail.toLowerCase();
  return (
    status === 404 ||
    lower.includes("no longer available") ||
    lower.includes("not found") ||
    lower.includes("not supported for generatecontent") ||
    lower.includes("deprecated")
  );
}

/**
 * Descobre dinamicamente modelos Flash ativos na chave do usuário via GET /v1beta/models.
 */
async function discoverAvailableFlashModels(
  apiKey: string,
  signal?: AbortSignal
): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal }
    );
    if (!res.ok) return [];
    const json: any = await res.json();
    const models: any[] = Array.isArray(json?.models) ? json.models : [];
    const candidates = models
      .filter(
        (m) =>
          typeof m?.name === "string" &&
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          m.name.toLowerCase().includes("flash") &&
          !m.name.toLowerCase().includes("embedding") &&
          !m.name.toLowerCase().includes("tts")
      )
      .map((m) => String(m.name).replace(/^models\//, ""));

    // Prioriza versões mais recentes (ex.: gemini-3.x, gemini-2.5)
    return candidates.sort((a, b) => b.localeCompare(a)).slice(0, 4);
  } catch {
    return [];
  }
}

export interface GeminiCallResult {
  ok: boolean;
  model: string;
  status: number;
  json?: any;
  errorDetail?: string;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...init, signal: controller?.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Executa `:generateContent` com fallback automático de modelo e timeout individual
 * por tentativa (evita estourar timeout compartilhado ou falhar em modelos descontinuados).
 */
export async function callGeminiGenerateContent(params: {
  apiKey: string;
  preferredModel?: string;
  body: Record<string, any>;
  timeoutMs?: number;
}): Promise<GeminiCallResult> {
  const apiKey = params.apiKey.trim();
  const preferred = (params.preferredModel || DEFAULT_GEMINI_MODEL).trim();
  const perAttemptTimeoutMs = params.timeoutMs || 25000;

  const tried = new Set<string>();
  const queue = [preferred, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== preferred)];
  let discoveredTried = false;
  let lastStatus = 0;
  let lastDetail = "";
  let lastModel = preferred;

  while (queue.length > 0) {
    const model = queue.shift()!;
    if (tried.has(model)) continue;
    tried.add(model);
    lastModel = model;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    let res: Response;
    try {
      res = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params.body),
        },
        perAttemptTimeoutMs
      );
    } catch (err: any) {
      // Se um modelo mais pesado der timeout (AbortError), tenta o próximo (ex.: flash-lite)
      if (err?.name === "AbortError" && queue.length > 0) {
        lastStatus = 408;
        lastDetail = `Timeout ao aguardar ${model}`;
        continue;
      }
      throw err;
    }

    lastStatus = res.status;

    if (res.ok) {
      const json = await res.json();
      if (model !== preferred) {
        runtimeModel = model;
      }
      return { ok: true, model, status: res.status, json };
    }

    let detail = `Erro HTTP ${res.status}`;
    try {
      const errJson: any = await res.json();
      if (errJson?.error?.message) detail = String(errJson.error.message);
    } catch {
      // Sem JSON de erro
    }
    lastDetail = detail;

    // Se o erro é de modelo descontinuado/indisponível, tenta próximos da lista e, se esgotar, descobre via API
    if (isModelUnavailableError(res.status, detail)) {
      if (queue.length === 0 && !discoveredTried) {
        discoveredTried = true;
        const discovered = await discoverAvailableFlashModels(apiKey);
        for (const d of discovered) {
          if (!tried.has(d) && !queue.includes(d)) queue.push(d);
        }
      }
      continue;
    }

    // Outros erros (403 chave inválida, 429 cota etc.) retornam imediatamente
    return { ok: false, model, status: res.status, errorDetail: detail };
  }

  return {
    ok: false,
    model: lastModel,
    status: lastStatus || 404,
    errorDetail: lastDetail || "Nenhum modelo Gemini Flash disponível nesta chave.",
  };
}

/**
 * Testa a conexão real com o Gemini Developer API (com auto-descoberta de modelo).
 */
export async function testGeminiConnection(
  customApiKey?: string,
  customModel?: GeminiModelId
): Promise<GeminiTestResult> {
  const cfg = getGeminiConfig();
  const apiKey = String(customApiKey ?? cfg.apiKey ?? "").trim();
  const model = customModel || cfg.model || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    return {
      ok: false,
      latencyMs: 0,
      model,
      message: "Informe uma chave da Gemini API (começa com AIza...) para testar.",
    };
  }

  const startedAt = Date.now();

  try {
    const result = await callGeminiGenerateContent({
      apiKey,
      preferredModel: model,
      timeoutMs: 25000,
      body: {
        contents: [
          {
            role: "user",
            parts: [{ text: "Responda apenas com a palavra: OK" }],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 64,
        },
      },
    });

    const latencyMs = Date.now() - startedAt;

    if (!result.ok) {
      const detail = result.errorDetail || `Erro HTTP ${result.status}`;
      if (result.status === 400 || result.status === 403) {
        return {
          ok: false,
          latencyMs,
          model: result.model,
          message: `Chave recusada pela API do Google (${result.status}). Verifique se copiou a chave correta do Google AI Studio. Detalhe: ${detail}`,
        };
      }
      if (result.status === 429) {
        return {
          ok: false,
          latencyMs,
          model: result.model,
          message:
            "Limite momentâneo do Tier Gratuito atingido (429). Aguarde alguns segundos e tente novamente.",
        };
      }
      return {
        ok: false,
        latencyMs,
        model: result.model,
        message: `Não foi possível conectar ao Gemini: ${detail}`,
      };
    }

    const switchedNote =
      result.model !== model
        ? ` (ajustado automaticamente para ${result.model})`
        : "";

    return {
      ok: true,
      latencyMs,
      model: result.model,
      message: `Conectado com sucesso ao ${result.model}${switchedNote} (${latencyMs} ms)! Chat Híbrido e Análise de Foto/Vídeo ativados.`,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err?.name === "AbortError";
    return {
      ok: false,
      latencyMs,
      model,
      message: isAbort
        ? "Tempo limite excedido ao contatar a API do Google. Verifique sua internet."
        : "Falha de rede ao testar a conexão. O modo RAG Local continuará funcionando offline.",
    };
  }
}
