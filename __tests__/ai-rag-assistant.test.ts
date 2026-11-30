import {
  retrieveRelevantDocs,
  buildAnonymizedFarmContext,
  askFarmCareAssistant,
} from "../src/ai/ragEngine";
import {
  clearGeminiAppKey,
  getGeminiConfig,
  resetGeminiConfigForTests,
  saveGeminiConfig,
  testGeminiConnection,
} from "../src/ai/geminiConfig";

describe("Assistente IA Interno com RAG & Modo Híbrido Gemini", () => {
  const originalKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    resetGeminiConfigForTests();
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    } else {
      process.env.EXPO_PUBLIC_GEMINI_API_KEY = originalKey;
    }
    global.fetch = originalFetch;
    resetGeminiConfigForTests();
  });
  it("recupera corretamente guias do app via BM25 (Loja QR, PDF, ViaCEP)", () => {
    const lojaMatches = retrieveRelevantDocs("como ativar loja online com qr code e whatsapp");
    expect(lojaMatches[0].doc.id).toBe("app_vendas_crm_loja_qr");

    const pdfMatches = retrieveRelevantDocs("exportar relatorio sisbov em pdf");
    expect(pdfMatches[0].doc.id).toBe("app_relatorios_sisbov_pdf");

    const cepMatches = retrieveRelevantDocs("cadastrar novo criadouro com viacep");
    expect(cepMatches[0].doc.id).toBe("app_novo_criadouro");
  });

  it("recupera protocolos veterinários (FAMACHA, estresse térmico ITU) e inclui aviso CRMV", async () => {
    const reply = await askFarmCareAssistant({
      query: "Protocolo FAMACHA graus 1 a 5 anemia em ovinos",
      role: "veterinario",
      useCloudAi: false,
    });

    expect(reply.engine).toBe("rag-local");
    expect(reply.sources[0].id).toBe("vet_famacha");
    expect(reply.answer).toContain("Haemonchus contortus");
    expect(reply.includesVetDisclaimer).toBe(true);
    expect(reply.answer).toContain("CRMV");
    expect(reply.suggestedActions.some((a) => a.route.includes("ovinos"))).toBe(true);
  });

  it("gera diagnóstico de prioridades do criadouro preservando anonimato LGPD (zero PII)", async () => {
    const farms = [
      {
        id: "f1",
        nome: "Fazenda Secreta",
        proprietario: "João Confidencial",
        email: "joao@privado.com.br",
        telefone: "11999998888",
        endereco: "Rua Particular 123",
        stocksExploracao: [
          { nome: "Ração Postura", quantidade: 2, estoqueMinimo: 10 },
        ],
        encomendas: [
          { valorTotal: 180, statusPedido: "pendente", statusPagamento: "pendente" },
        ],
        clientes: [{ nome: "Maria Cliente Privada", telefone: "11988887777" }],
      },
    ];
    const animals = [
      { especie: "bovino", sexo: "F", prenha: true },
      { especie: "bovino", sexo: "F", prenha: false },
    ];

    const ctx = buildAnonymizedFarmContext({ farms, animals });
    const serialized = JSON.stringify(ctx);
    expect(serialized).not.toContain("joao@privado.com.br");
    expect(serialized).not.toContain("11999998888");
    expect(serialized).not.toContain("Maria Cliente Privada");
    expect(ctx.alertasEstoqueBaixo).toBe(1);
    expect(ctx.encomendasAbertas).toBe(1);

    const reply = await askFarmCareAssistant({
      query: "Quais minhas prioridades hoje na minha criação?",
      role: "criador",
      farms,
      animals,
      useCloudAi: false,
    });

    expect(reply.answer).toContain("Diagnóstico Rápido");
    expect(reply.answer).toContain("Ração Postura");
    expect(reply.answer).toContain("1 encomenda(s) aberta(s)");
  });

  it("retorna fallback no_api_key quando Modo Híbrido está ligado mas ainda sem chave", async () => {
    const reply = await askFarmCareAssistant({
      query: "Qual o manejo ideal de colostro para cabritos?",
      role: "criador",
      useCloudAi: true,
    });

    expect(reply.engine).toBe("rag-local");
    expect(reply.cloudFallbackReason).toBe("no_api_key");
  });

  it("executa Modo Híbrido com Gemini 3.8 Flash usando chave configurada no app + histórico conversacional", async () => {
    await saveGeminiConfig({
      apiKey: "AIza-chave-teste-app",
      model: "gemini-3.8-flash",
      enabled: true,
    });

    expect(getGeminiConfig().source).toBe("app");

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: "Forneça colostro nas primeiras 6 horas de vida (10% do peso vivo) e consulte seu Médico Veterinário (CRMV).",
                },
              ],
            },
          },
        ],
      }),
    });
    global.fetch = mockFetch as any;

    const reply = await askFarmCareAssistant({
      query: "E se a cabra não tiver leite suficiente?",
      role: "veterinario",
      useCloudAi: true,
      history: [
        { sender: "user", text: "Como fazer manejo de colostro em cabritos?" },
        { sender: "bot", text: "Ofereça colostro nas primeiras horas de vida." },
      ],
    });

    expect(reply.engine).toBe("firebase-ai-gemini");
    expect(reply.modelUsed).toBe("gemini-3.8-flash");
    expect(reply.answer).toContain("colostro");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const calledUrl = String(mockFetch.mock.calls[0][0]);
    const body = JSON.parse(String(mockFetch.mock.calls[0][1]?.body || "{}"));
    expect(calledUrl).toContain("gemini-3.8-flash:generateContent");
    expect(body.systemInstruction?.parts?.[0]?.text).toContain("Medicina Veterinária");
    expect(body.contents.length).toBe(3); // 2 turnos de histórico + pergunta atual

    await clearGeminiAppKey();
    expect(getGeminiConfig().source).toBe("none");
  });

  it("testa conexão Gemini com fallback automático de modelo descontinuado e erro 403", async () => {
    const emptyRes = await testGeminiConnection("");
    expect(emptyRes.ok).toBe(false);

    // Simula modelo antigo descontinuado (404) -> fallback automático para gemini-3.8-flash
    const fallbackFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({
          error: {
            message:
              "This model models/gemini-2.5-flash is no longer available to new users.",
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "OK" }] } }] }),
      });
    global.fetch = fallbackFetch as any;

    const okRes = await testGeminiConnection("AIza-valida", "gemini-2.5-flash");
    expect(okRes.ok).toBe(true);
    expect(okRes.model).toBe("gemini-3.8-flash");
    expect(okRes.message).toContain("gemini-3.8-flash");

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: { message: "API key not valid" } }),
    }) as any;
    const errRes = await testGeminiConnection("AIza-invalida", "gemini-3.8-flash");
    expect(errRes.ok).toBe(false);
    expect(errRes.message).toContain("403");
  });

  it("envia foto/vídeo multimodal no chat para o Gemini e faz triagem orientativa quando offline", async () => {
    // 1) Offline / sem chave -> entrega orientação local + aviso CRMV
    const offlineMediaReply = await askFarmCareAssistant({
      query: "",
      role: "criador",
      useCloudAi: false,
      attachment: {
        mediaType: "video",
        uri: "data:image/jpeg;base64,AAAA",
        base64: "AAAA",
        mimeType: "image/jpeg",
        durationSec: 6,
      },
    });
    expect(offlineMediaReply.engine).toBe("rag-local");
    expect(offlineMediaReply.answer).toContain("vídeo");
    expect(offlineMediaReply.includesVetDisclaimer).toBe(true);

    // 2) Com Gemini ativo -> envia inline_data no payload multimodal
    await saveGeminiConfig({
      apiKey: "AIza-multimodal-chat",
      model: "gemini-3.8-flash",
      enabled: true,
    });

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: "Observa-se boa condição corporal na imagem. Mantenha água fresca e acompanhamento veterinário (CRMV).",
                },
              ],
            },
          },
        ],
      }),
    });
    global.fetch = mockFetch as any;

    const cloudMediaReply = await askFarmCareAssistant({
      query: "Como está a condição corporal deste animal?",
      role: "veterinario",
      useCloudAi: true,
      attachment: {
        mediaType: "image",
        uri: "data:image/jpeg;base64,/9j/4AAQ",
        base64: "/9j/4AAQ",
        mimeType: "image/jpeg",
        fileName: "vaca.jpg",
      },
    });

    expect(cloudMediaReply.engine).toBe("firebase-ai-gemini");
    expect(cloudMediaReply.answer).toContain("condição corporal");
    const sentBody = JSON.parse(String(mockFetch.mock.calls[0][1]?.body || "{}"));
    const lastTurnParts = sentBody.contents[sentBody.contents.length - 1].parts;
    expect(lastTurnParts.some((p: any) => p.inline_data?.data === "/9j/4AAQ")).toBe(true);
  });
});
