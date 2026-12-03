import {
  analyzeAnimalMediaHealth,
  buildAnimalLifeTimeline,
  createDiseaseRecord,
  createMedicationRecord,
} from "../src/ai/animalHealthAi";
import {
  buildAnimalMedicalRecordPdfData,
  buildPdfHtmlDocument,
} from "../src/export/pdfExporter";
import { saveGeminiConfig } from "../src/ai/geminiConfig";

describe("Prontuário de Vida & IA de Saúde Animal (Foto/Vídeo)", () => {
  const originalApiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    } else {
      process.env.EXPO_PUBLIC_GEMINI_API_KEY = originalApiKey;
    }
    global.fetch = originalFetch;
  });

  test("cria registros estruturados de doenças e medicamentos (quando e por quê)", () => {
    const disease = createDiseaseRecord({
      nome: "Mastite Subclínica",
      dataInicio: "2026-08-10",
      gravidade: "moderada",
      status: "em_tratamento",
      sintomas: "CMT positivo e redução de leite",
      veterinario: "Dr. Carlos CRMV-SP 12345",
      obs: "Ordenhar por último",
    });

    expect(disease.id).toMatch(/^doenca_/);
    expect(disease.nome).toBe("Mastite Subclínica");
    expect(disease.dataInicio).toBe("2026-08-10");
    expect(disease.gravidade).toBe("moderada");
    expect(disease.status).toBe("em_tratamento");

    const med = createMedicationRecord({
      remedio: "Cefalexina Intramamária",
      dataAplicacao: "2026-08-11",
      motivo: "Tratamento da mastite no quarto posterior esquerdo",
      doencaRelacionada: "Mastite Subclínica",
      dose: "1 seringa / 24h",
      via: "Intramamária",
      carenciaDias: "4",
      veterinario: "Dr. Carlos",
    });

    expect(med.id).toMatch(/^med_/);
    expect(med.remedio).toBe("Cefalexina Intramamária");
    expect(med.motivo).toContain("mastite");
    expect(med.carenciaDias).toBe(4);
  });

  test("monta linha do tempo de vida ordenada com nascimento, doenças, remédios e análises IA", () => {
    const animal = {
      id: "a1",
      nome: "Estrela",
      especie: "bovino",
      raca: "Girolando",
      dataNacimento: "2024-03-15",
      pesoNascimento: 36,
      historicoDoencas: [
        createDiseaseRecord({
          nome: "Tristeza Parasitária",
          dataInicio: "2025-05-01",
          gravidade: "grave",
          status: "recuperado",
          sintomas: "Febre e apatia",
        }),
      ],
      historicoMedicamentos: [
        createMedicationRecord({
          remedio: "Imidocarb",
          dataAplicacao: "2025-05-02",
          motivo: "Controle de babesiose",
          doencaRelacionada: "Tristeza Parasitária",
          dose: "1 mL / 40 kg",
          carenciaDias: 28,
        }),
      ],
      historicoAnalisesIa: [
        {
          id: "ai_1",
          data: "2026-01-10",
          mediaType: "image",
          area: "olhos_mucosa",
          areaLabel: "Olhos / Mucosa (FAMACHA)",
          sintomasRelatados: "Mucosa rosada",
          engine: "vet-ai-local",
          nivelUrgencia: "baixa",
          urgenciaLabel: "Baixa",
          resumoClinico: "Avaliação preventiva estável.",
          hipotesesTecnicas: [],
          cuidadosImediatos: [],
          alertasHistorico: [],
          perguntasVeterinario: [],
          sinaisEmergencia: [],
        },
      ],
    };

    const timeline = buildAnimalLifeTimeline(animal);
    expect(timeline.length).toBeGreaterThanOrEqual(4);
    expect(timeline.some((ev) => ev.tipo === "nascimento")).toBe(true);
    expect(timeline.some((ev) => ev.tipo === "doenca")).toBe(true);
    expect(timeline.some((ev) => ev.tipo === "remedio")).toBe(true);
    expect(timeline.some((ev) => ev.tipo === "analise_ia")).toBe(true);
    // Ordenado do mais recente para o mais antigo
    expect(timeline[0].data >= timeline[timeline.length - 1].data).toBe(true);
  });

  test("executa triagem clínica local especializada para ovino (FAMACHA) e cruza alertas do prontuário", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const animal = {
      id: "ov1",
      nome: "Lã Branca",
      especie: "ovino",
      raca: "Dorper",
      peso: 48,
      historicoDoencas: [
        createDiseaseRecord({
          nome: "Hemoncose",
          dataInicio: today,
          gravidade: "moderada",
          status: "em_tratamento",
        }),
      ],
      historicoMedicamentos: [
        createMedicationRecord({
          remedio: "Monepantel",
          dataAplicacao: today,
          motivo: "Vermifugação estratégica",
          carenciaDias: 14,
        }),
      ],
    };

    const result = await analyzeAnimalMediaHealth({
      animal,
      area: "olhos_mucosa",
      sintomas: "Mucosa pálida e edema submandibular",
      mediaType: "image",
      mediaPreviewUri: "data:image/jpeg;base64,/9j/4AAQ",
    });

    expect(result.engine).toBe("vet-ai-local");
    expect(result.area).toBe("olhos_mucosa");
    expect(result.hipotesesTecnicas.join(" ").toLowerCase()).toMatch(/famacha|haemonchus|verminose|anemia/);
    expect(result.alertasHistorico.length).toBeGreaterThanOrEqual(2);
    expect(result.alertasHistorico.join(" ")).toContain("Hemoncose");
    expect(result.alertasHistorico.join(" ")).toContain("Monepantel");
    expect(result.sinaisEmergencia.length).toBeGreaterThan(0);
  });

  test("classifica urgência alta diante de sinais críticos em vídeo e faz triagem segura", async () => {
    const result = await analyzeAnimalMediaHealth({
      animal: { nome: "Thor", especie: "felino", raca: "Maine Coon" },
      area: "respiracao_comportamento",
      sintomas: "Respiração com boca aberta e falta de ar intensa",
      mediaType: "video",
    });

    expect(result.engine).toBe("vet-ai-local");
    expect(result.mediaType).toBe("video");
    expect(result.nivelUrgencia).toBe("alta");
  });

  test("usa Gemini Multimodal quando chave está configurada e faz fallback se a API falhar", async () => {
    await saveGeminiConfig({ apiKey: "test-gemini-key", enabled: true });

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    nivelUrgencia: "moderada",
                    resumoClinico: "Lesão circular alopécica compatível com dermatofitose ou ectoparasitas.",
                    hipotesesTecnicas: ["Dermatofitose (Microsporum)", "Sarna demodécica"],
                    cuidadosImediatos: ["Evitar automedicação tópica", "Isolar cama e escovas"],
                    perguntasVeterinario: ["Indicação de raspado de pele e lâmpada de Wood?"],
                    sinaisEmergencia: ["Disseminação rápida com febre ou secreção purulenta"],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    global.fetch = mockFetch as any;

    const cloudResult = await analyzeAnimalMediaHealth({
      animal: {
        nome: "Rex",
        especie: "canino",
        raca: "Pastor Alemão",
        proprietarioEmail: "segredo@exemplo.com",
      },
      area: "pele_pelagem",
      sintomas: "Falha de pelo circular no dorso",
      mediaType: "image",
      imageBase64: "AAAA",
      mimeType: "image/jpeg",
    });

    expect(cloudResult.engine).toBe("gemini-multimodal");
    expect(cloudResult.nivelUrgencia).toBe("moderada");
    expect(cloudResult.resumoClinico).toContain("dermatofitose");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const requestBody = String(mockFetch.mock.calls[0][1]?.body || "");
    expect(requestBody).toContain("inline_data");
    expect(requestBody).not.toContain("segredo@exemplo.com");

    // Fallback se a rede/API falhar
    global.fetch = jest.fn().mockRejectedValue(new Error("offline")) as any;
    const fallbackResult = await analyzeAnimalMediaHealth({
      animal: { nome: "Rex", especie: "canino" },
      area: "pele_pelagem",
      sintomas: "Coceira intensa",
      mediaType: "image",
      imageBase64: "AAAA",
    });
    expect(fallbackResult.engine).toBe("vet-ai-local");
  });

  test("gera documento PDF A4 do prontuário completo com doenças, remédios e análises IA", () => {
    const doc = buildAnimalMedicalRecordPdfData({
      farmName: "Criadouro Vale Verde",
      speciesLabel: "Felino",
      animal: {
        nome: "Luna",
        raca: "Maine Coon",
        codigoEms: "MCO n 22",
        peso: 5.4,
        historicoDoencas: [
          createDiseaseRecord({
            nome: "Rinotraqueíte",
            dataInicio: "2026-02-10",
            gravidade: "leve",
            status: "recuperado",
            sintomas: "Espirros leves",
          }),
        ],
        historicoMedicamentos: [
          createMedicationRecord({
            remedio: "Vacina V4",
            dataAplicacao: "2026-03-01",
            motivo: "Reforço anual preventivo",
            dose: "1 dose SC",
            via: "Subcutânea",
          }),
        ],
        historicoAnalisesIa: [
          {
            data: "2026-04-05",
            mediaType: "image",
            areaLabel: "Olhos / Mucosa",
            nivelUrgencia: "baixa",
            resumoClinico: "Mucosa saudável e olhos límpidos.",
          },
        ],
      },
    });

    const html = buildPdfHtmlDocument(doc);
    expect(html).toContain("Prontuário &amp; Histórico de Vida — Luna");
    expect(html).toContain("Rinotraqueíte");
    expect(html).toContain("Vacina V4");
    expect(html).toContain("Reforço anual preventivo");
    expect(html).toContain("Mucosa saudável e olhos límpidos.");
    expect(html).toContain("CRMV");
  });
});
