import {
  parseRfidTag,
  parseElectronicScalePayload,
  matchAnimalByTag,
} from "../src/hardware/fieldHardware";

jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  Alert: { alert: jest.fn() },
  Linking: { openURL: jest.fn(() => Promise.resolve()) },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const {
  PROTOCOLO_TEMPLATES,
  applyAutomaticStockDeduction,
  buildProtocolExecution,
  executeProtocolStep,
} = require("../functions/inventoryProtocols");

describe("Saída Automática de Estoque & Protocolos Reprodutivos", () => {
  const baseEstoque = [
    {
      id: "med-1",
      nome: "Benzoato de Estradiol",
      categoria: "medicamento",
      unidade: "mL",
      quantidade: 12,
      estoqueMinimo: 5,
    },
    {
      id: "sem-1",
      nome: "Sêmen Nelore PO",
      categoria: "reprodutivo",
      unidade: "doses",
      quantidade: 4,
      estoqueMinimo: 3,
    },
  ];

  it("realiza saída automática, gera log e dispara alerta de estoque baixo", () => {
    const res = applyAutomaticStockDeduction({
      estoque: baseEstoque,
      itemId: "sem-1",
      quantidade: 2,
      motivo: "Inseminação IATF",
      animalNome: "Mimosa",
    });

    expect(res.ok).toBe(true);
    expect(res.estoque.find((i: { id: string }) => i.id === "sem-1").quantidade).toBe(2);
    expect(res.log.tipo).toBe("SAIDA_AUTOMATICA");
    expect(res.log.saldoAnterior).toBe(4);
    expect(res.log.saldoPosterior).toBe(2);
    expect(res.lowStockWarning).toContain("estoque baixo");
  });

  it("bloqueia baixa automática quando o saldo é insuficiente", () => {
    const res = applyAutomaticStockDeduction({
      estoque: baseEstoque,
      itemId: "sem-1",
      quantidade: 10,
      motivo: "Lote grande",
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain("Estoque insuficiente");
    expect(res.estoque[1].quantidade).toBe(4);
  });

  it("agenda protocolo D0-D8-D10-D40 e executa etapas com baixa proporcional ao lote", () => {
    const template = {
      ...PROTOCOLO_TEMPLATES[0],
      etapas: PROTOCOLO_TEMPLATES[0].etapas.map((e: Record<string, unknown>, idx: number) => ({
        ...e,
        itemEstoqueId: idx === 0 ? "med-1" : idx === 2 ? "sem-1" : "",
        quantidadeDose: idx === 0 ? 2 : idx === 2 ? 1 : 0,
      })),
    };

    const exec = buildProtocolExecution({
      id: "exec-1",
      protocolo: template,
      animalIds: ["a1", "a2", "a3"],
      animalNomes: ["Vaca 1", "Vaca 2", "Vaca 3"],
      dataInicio: new Date(2026, 10, 1), // 2026-11-01
    });

    expect(exec.etapas[0].dataPrevista).toBe("2026-11-01"); // D0
    expect(exec.etapas[1].dataPrevista).toBe("2026-11-09"); // D8
    expect(exec.etapas[2].dataPrevista).toBe("2026-11-11"); // D10
    expect(exec.etapas[3].dataPrevista).toBe("2026-12-11"); // D40

    // Executa D0: 3 matrizes * 2 mL = 6 mL de Benzoato (12 -> 6)
    const step0 = executeProtocolStep({
      execution: exec,
      etapaId: exec.etapas[0].id,
      estoque: baseEstoque,
    });
    expect(step0.ok).toBe(true);
    expect(step0.estoque.find((i: { id: string }) => i.id === "med-1").quantidade).toBe(6);
    expect(step0.execution.etapas[0].concluida).toBe(true);
    expect(step0.execution.status).toBe("em_andamento");

    // Executa D10 (IA): 3 matrizes * 1 dose = 3 doses de Sêmen (4 -> 1, dispara alerta baixo)
    const step2 = executeProtocolStep({
      execution: step0.execution,
      etapaId: exec.etapas[2].id,
      estoque: step0.estoque,
    });
    expect(step2.ok).toBe(true);
    expect(step2.estoque.find((i: { id: string }) => i.id === "sem-1").quantidade).toBe(1);
    expect(step2.lowStockWarning).toContain("estoque baixo");
  });
});

describe("Hardware de Curral — Leitores RFID, Brincos e Balanças Eletrônicas", () => {
  it("interpreta tags ISO 11784/11785, SISBOV 15 dígitos e brincos visuais", () => {
    const sisbov = parseRfidTag("105 500000000001");
    expect(sisbov.format).toBe("SISBOV_15");
    expect(sisbov.normalized).toBe("105500000000001");
    expect(sisbov.countryCode).toBe("105");

    const iso = parseRfidTag("RFID:982 000401234567");
    expect(iso.format).toBe("ISO_11784_RFID");
    expect(iso.normalized).toBe("982000401234567");

    const visual = parseRfidTag("#br-042");
    expect(visual.format).toBe("VISUAL_BRINCO");
    expect(visual.normalized).toBe("BR-042");
  });

  it("interpreta frames de balanças eletrônicas (estabilizado, instável e libras)", () => {
    const stable = parseElectronicScalePayload("ST,GS,+00485.5kg");
    expect(stable.weightKg).toBe(485.5);
    expect(stable.stable).toBe(true);

    const unstable = parseElectronicScalePayload("US,NT,+00320.0kg");
    expect(unstable.weightKg).toBe(320);
    expect(unstable.stable).toBe(false);

    const pounds = parseElectronicScalePayload("ST 1000 lb");
    expect(pounds.weightKg).toBeCloseTo(453.59, 1);
    expect(pounds.stable).toBe(true);
  });

  it("localiza animal no plantel pela tag RFID/SISBOV ou brinco", () => {
    const animals = [
      { id: "1", nome: "Mimosa", sisbov: "105500000000001", brinco: "BR-001" },
      { id: "2", nome: "Trovão", sisbov: "", brinco: "EQ-009" },
    ];

    const bySisbov = matchAnimalByTag(animals, "105 500000000001");
    expect(bySisbov.animal?.nome).toBe("Mimosa");

    const byBrinco = matchAnimalByTag(animals, "eq-009");
    expect(byBrinco.animal?.nome).toBe("Trovão");
  });
});
