import {
  DOG_FCI_GROUPS,
  classifyDogBreed,
  evaluateEpmuras,
  buildEquineResenha,
  calculateIncubationSchedule,
  calculateLayingRate,
  FAMACHA_GRADES,
  calculateSwineMetrics,
  calculateApiaryMetrics,
  calculateRabbitCycle,
} from "../src/tools/speciesStandards";
import { buildCreationAnalytics } from "../src/analytics/farmCharts";

describe("Normas Oficiais por Espécie e Gráficos/Porcentagens da Criação", () => {
  it("classifica cães pelos 11 grupos CBKC/FCI", () => {
    expect(DOG_FCI_GROUPS).toHaveLength(11);
    const border = classifyDogBreed("Border Collie");
    expect(border?.group.code).toBe("FCI-G1");
    const bully = classifyDogBreed("American Bully");
    expect(bully?.group.code).toBe("CBKC-G11");
    expect(bully?.group.exclusiveCbkc).toBe(true);
  });

  it("avalia bovinos/búfalos pela tabela ABCZ EPMURAS", () => {
    const elite = evaluateEpmuras({ E: 6, P: 5, M: 6, U: 5, R: 4, A: 4, S: 4 });
    expect(elite.code).toBe("E6 P5 M6 U5 R4 A4 S4");
    expect(elite.totalPoints).toBe(34);
    expect(elite.scorePercent).toBeCloseTo(94.4, 1);
    expect(elite.classification).toBe("Elite / Doador");
  });

  it("gera resenha oficial de equinos ABCCMM/ABQM e alerta cremelo na ABCCMM", () => {
    const mm = buildEquineResenha({
      associationId: "abccmm",
      coatId: "cremelo",
      headMark: "Estrela na fronte",
      legMark: "Sem calçamentos",
    });
    expect(mm.code).toContain("ABCCMM");
    expect(mm.warning).toContain("cremelo");

    const qm = buildEquineResenha({
      associationId: "abqm",
      coatId: "alaza",
      headMark: "Sem particularidades na cabeça",
      legMark: "Baixo calçado (quartela/boleto)",
    });
    expect(qm.warning).toBeNull();
  });

  it("calcula incubação artificial (galinha 21d, pato 28d, pato mudo 35d) e taxa de postura %", () => {
    const start = new Date(2026, 0, 1);
    const galinha = calculateIncubationSchedule("galinha", start);
    expect(galinha.stopTurningDateIso).toBe("2026-01-19");
    expect(galinha.hatchDateIso).toBe("2026-01-22");

    const patoMudo = calculateIncubationSchedule("pato_mudo", start);
    expect(patoMudo.hatchDateIso).toBe("2026-02-05");

    const postura = calculateLayingRate(34, 40);
    expect(postura.ratePercent).toBe(85);
  });

  it("expõe graus FAMACHA 1–5 e calcula índices ABCS (suínos), apicultura e cunicultura", () => {
    expect(FAMACHA_GRADES).toHaveLength(5);
    expect(FAMACHA_GRADES[4].severity).toBe("danger");

    const swine = calculateSwineMetrics({
      feedKg: 240,
      weightGainKg: 100,
      littersPerYear: 2.4,
      weanedPerLitter: 12.5,
    });
    expect(swine.ca).toBe(2.4);
    expect(swine.dfa).toBe(30);

    const apiary = calculateApiaryMetrics({
      honeyKgYear: 360,
      activeHives: 12,
      totalHives: 15,
    });
    expect(apiary.kgPerHive).toBe(30);
    expect(apiary.occupationPct).toBe(80);

    const rabbit = calculateRabbitCycle(new Date(2026, 0, 1), 30);
    expect(rabbit.palpationDateIso).toBe("2026-01-15");
    expect(rabbit.birthDateIso).toBe("2026-02-01");
    expect(rabbit.heatStressAlert).toBe(true);
  });

  it("gera gráficos e porcentagens consolidadas da criação (espécies, sexo, reprodução, produção, vendas e stocks)", () => {
    const analytics = buildCreationAnalytics({
      animals: [
        { especie: "bovino", sexo: "F", fase: "cria", prenha: true, cio: false, desmamado: false, inseminacao: [{ resultado: "positiva" }] },
        { especie: "bovino", sexo: "F", fase: "recria", prenha: false, cio: true, desmamado: true, inseminacao: [{ resultado: "negativa" }] },
        { especie: "canino", sexo: "M", fase: "reproducao", prenha: false, cio: false, desmamado: true, inseminacao: [] },
        { especie: "felino", sexo: "F", fase: "cria", prenha: true, cio: false, desmamado: false, inseminacao: [] },
      ],
      farm: {
        lotesAnimais: [{ especie: "ave", quantidade: 16, status: "ativo" }],
        producaoDiaria: [
          { tipo: "ovos", quantidade: 60 },
          { tipo: "mel", quantidade: 40 },
        ],
        encomendas: [
          { valorTotal: 300, statusPedido: "entregue", statusPagamento: "pago" },
          { valorTotal: 200, statusPedido: "pendente", statusPagamento: "pendente" },
        ],
        custos: [{ valor: 150 }],
        stocksExploracao: [
          { quantidade: 20, estoqueMinimo: 5 },
          { quantidade: 2, estoqueMinimo: 10 },
        ],
      },
    });

    expect(analytics.totalAnimalsAndBatches).toBe(20); // 4 individuais + 16 aves no lote
    expect(analytics.speciesDistribution[0].id).toBe("ave");
    expect(analytics.speciesDistribution[0].percent).toBe(80);

    expect(analytics.sexDistribution.find((s) => s.id === "F")?.percent).toBe(75);
    expect(analytics.sexDistribution.find((s) => s.id === "M")?.percent).toBe(25);

    const prenhez = analytics.reproductionRates.find((r) => r.id === "prenhez");
    expect(prenhez?.percent).toBeCloseTo(66.7, 1);

    expect(analytics.productionDistribution[0].percent).toBe(60);
    expect(analytics.financialBreakdown.recebidoPct).toBe(60);
    expect(analytics.financialBreakdown.aReceberPct).toBe(40);
    expect(analytics.financialBreakdown.margemLucroPct).toBe(70);

    expect(analytics.stockHealth.okPercent).toBe(50);
    expect(analytics.stockHealth.lowPercent).toBe(50);
  });
});
