import { formatGeoCoords } from "../src/field/geoAndMedia";

jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  Alert: { alert: jest.fn() },
  Linking: { openURL: jest.fn(() => Promise.resolve()) },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const {
  parseBosVoiceCommand,
  calculatePaddockStockingMap,
  buildAnimalWeightEvolution,
} = require("../functions/fieldOperations");

describe("Assistente de Voz BOS, Mapa de Taxa de Lotação e Evolução de Peso", () => {
  it("interpreta comandos de voz BOS para Nascimento, Morte, Nutrição e Movimentação", () => {
    const nasc = parseBosVoiceCommand("Nascimento fêmea brinco 405 peso 36 kg no Pasto 01");
    expect(nasc.intent).toBe("nascimento");
    expect(nasc.data.sexo).toBe("F");
    expect(nasc.data.brinco).toBe("405");
    expect(nasc.data.peso).toBe(36);
    expect(nasc.data.pasto).toContain("Pasto 01");

    const morte = parseBosVoiceCommand("Morte animal Mimosa motivo doença no Pasto 03");
    expect(morte.intent).toBe("morte");
    expect(morte.data.animalRef).toBe("Mimosa");
    expect(morte.data.motivo).toContain("doença");

    const nutri = parseBosVoiceCommand("Nutrição 20 sacos sal mineral no Pasto 02");
    expect(nutri.intent).toBe("nutricao");
    expect(nutri.data.quantidade).toBe(20);
    expect(nutri.data.unidade).toBe("sacos");
    expect(nutri.data.tipo).toBe("sal_mineral");

    const mov = parseBosVoiceCommand("Movimentar Mimosa para Confinamento A");
    expect(mov.intent).toBe("movimentacao");
    expect(mov.data.animalRef).toBe("Mimosa");
    expect(mov.data.destino).toBe("Confinamento A");
  });

  it("calcula taxa de lotação (UA/ha e cab./ha) por pasto ignorando animais em óbito", () => {
    const animals = [
      { id: "1", nome: "A1", pasto: "Pasto 01", peso: 450, status: "ativo" },
      { id: "2", nome: "A2", pasto: "Pasto 01", peso: 450, status: "ativo" },
      { id: "3", nome: "A3", pasto: "Pasto 01", peso: 450, status: "ativo" },
      { id: "4", nome: "Morto", pasto: "Pasto 01", peso: 450, status: "obito" },
      { id: "5", nome: "A5", pasto: "Pasto 02", peso: 450, status: "ativo" },
    ];
    const paddocks = [
      { id: "p1", nome: "Pasto 01", areaHa: 1, forrageira: "Braquiária" }, // 3 UA / 1 ha = 3.0 -> crítico
      { id: "p2", nome: "Pasto 02", areaHa: 2, forrageira: "Mombaça" }, // 1 UA / 2 ha = 0.5 -> ideal
    ];

    const map = calculatePaddockStockingMap({ animals, paddocks, farmAreaHa: 3 });
    const p1 = map.find((p: { nome: string }) => p.nome === "Pasto 01");
    const p2 = map.find((p: { nome: string }) => p.nome === "Pasto 02");

    expect(p1.cabecas).toBe(3); // Ignorou o óbito
    expect(p1.uaPorHa).toBe(3);
    expect(p1.statusLotacao).toBe("critico");

    expect(p2.cabecas).toBe(1);
    expect(p2.uaPorHa).toBe(0.5);
    expect(p2.statusLotacao).toBe("ideal");
  });

  it("constrói série cronológica de evolução de peso e formata coordenadas GPS", () => {
    const evolution = buildAnimalWeightEvolution({
      peso: 480,
      pesoNascimento: 35,
      dataNacimento: "2025-01-10",
      pesagens: [
        { id: "w1", data: "2026-01-10", pesoKg: 320 },
        { id: "w2", data: "2026-06-10", pesoKg: 480 },
      ],
    });

    expect(evolution.weights).toEqual([35, 320, 480]);
    expect(evolution.totalGainKg).toBe(445);
    expect(
      formatGeoCoords({
        lat: -16.686891,
        lng: -49.264794,
        accuracy: 10,
        capturedAt: "2026-11-29T12:00:00Z",
      })
    ).toBe("-16.68689, -49.26479");
  });
});
