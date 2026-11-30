import {
  formatCep,
  lookupViaCep,
  lookupCnpj,
  fetchFinancialMarketSnapshot,
  calculateFinanceBenchmarks,
  buildLivestockQuotes,
  calculateITU,
  fetchWeatherForCity,
  clearExternalApiCache,
} from "../src/services/externalApis";

describe("Integrações de APIs Públicas (ViaCEP, BrasilAPI, AwesomeAPI, Open-Meteo)", () => {
  beforeEach(() => {
    clearExternalApiCache();
    jest.restoreAllMocks();
  });

  it("formata CEP e consulta endereço via ViaCEP", async () => {
    expect(formatCep("01001000")).toBe("01001-000");

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        cep: "01001-000",
        logradouro: "Praça da Sé",
        bairro: "Sé",
        localidade: "São Paulo",
        uf: "SP",
      }),
    }) as any;

    const addr = await lookupViaCep("01001-000");
    expect(addr.cidade).toBe("São Paulo");
    expect(addr.uf).toBe("SP");
    expect(addr.formatted).toBe("Praça da Sé, Sé, São Paulo - SP");
  });

  it("rejeita CEP inválido ou não encontrado no ViaCEP", async () => {
    await expect(lookupViaCep("123")).rejects.toThrow("8 dígitos");

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ erro: true }),
    }) as any;

    await expect(lookupViaCep("99999999")).rejects.toThrow("não encontrado");
  });

  it("consulta empresa cliente via BrasilAPI CNPJ", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        nome_fantasia: "AGROPECUARIA CAMPO VERDE",
        razao_social: "AGROPECUARIA CAMPO VERDE LTDA",
        municipio: "CAMPINAS",
        uf: "SP",
        ddd_telefone_1: "1932001000",
        email: "compras@campoverde.com.br",
      }),
    }) as any;

    const company = await lookupCnpj("12.345.678/0001-99");
    expect(company.nomeFantasia).toBe("AGROPECUARIA CAMPO VERDE");
    expect(company.cidade).toBe("CAMPINAS");
    expect(company.uf).toBe("SP");
  });

  it("busca cotações USD/EUR (AwesomeAPI) e SELIC/CDI/IPCA (BrasilAPI) e calcula benchmarks financeiros", async () => {
    global.fetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes("awesomeapi")) {
        return {
          ok: true,
          json: async () => ({
            USDBRL: { bid: "5.50", pctChange: "0.45" },
            EURBRL: { bid: "6.00", pctChange: "-0.20" },
          }),
        };
      }
      return {
        ok: true,
        json: async () => [
          { nome: "Selic", valor: 12.0 },
          { nome: "CDI", valor: 12.0 },
          { nome: "IPCA", valor: 4.5 },
        ],
      };
    }) as any;

    const market = await fetchFinancialMarketSnapshot();
    expect(market.source).toBe("live");
    expect(market.usdBrl).toBe(5.5);
    expect(market.selicPct).toBe(12);
    expect(market.cdiPct).toBe(12);

    const bench = calculateFinanceBenchmarks({
      patrimonioBrl: 55000,
      lucroMensalBrl: 900,
      market,
    });
    expect(bench.patrimonioUsd).toBe(10000);
    expect(bench.cdiMensalPct).toBe(1);
    expect(bench.rendimentoCdiMensalBrl).toBe(550);
    expect(bench.superaCdi).toBe(true);

    const quotes = buildLivestockQuotes({ market, customArrobaBrl: 330 });
    expect(quotes.boiArrobaBrl).toBe(330);
    expect(quotes.vacaArrobaBrl).toBeCloseTo(303.6, 1);
    expect(quotes.boiArrobaUsd).toBe(60); // 330 / 5.50
    expect(quotes.milhoSaca60KgBrl).toBeGreaterThan(0);
  });

  it("calcula Índice de Estresse Térmico (ITU) e consulta clima Open-Meteo com fallback offline seguro", async () => {
    expect(calculateITU(22, 55).thermalStatus).toBe("conforto");
    expect(calculateITU(27, 65).thermalStatus).toBe("alerta");
    expect(calculateITU(34, 70).thermalStatus).toBe("estresse");

    // Simula modo offline -> deve devolver fallback seguro sem crashar
    global.fetch = jest.fn().mockRejectedValue(new Error("Network offline")) as any;
    const offlineWeather = await fetchWeatherForCity("Campinas");
    expect(offlineWeather.source).toBe("fallback");
    expect(offlineWeather.city).toBe("Campinas");
    expect(offlineWeather.itu).toBeGreaterThan(0);
  });
});
