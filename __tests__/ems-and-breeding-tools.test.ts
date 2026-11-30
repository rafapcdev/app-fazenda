import {
  EMS_FEDERATIONS,
  EMS_BREEDS,
  buildEmsCode,
  filterEmsCoats,
  getBreedsForFederation,
} from "../src/tools/emsCatalog";
import {
  calculateCOI,
  simulateMating,
  buildLitterPlan,
} from "../src/tools/breedingTools";

describe("Calculadora EMS (FIFe, FIFE-br, WCF, TICA) e Ferramentas Genéticas", () => {
  it("monta e decodifica BSH n 62 na FIFe/WCF/FIFE-br e omite sufixo de olhos na TICA", () => {
    expect(EMS_FEDERATIONS.map((f) => f.id)).toEqual(["fife", "fife-br", "wcf", "tica"]);
    expect(EMS_BREEDS.length).toBeGreaterThanOrEqual(47);

    const fife = buildEmsCode({
      federation: "fife",
      breedCode: "BSH",
      coatCode: "n",
      eyeCode: "62",
    });
    expect(fife.code).toBe("BSH n 62");
    expect(fife.breed?.name).toBe("British Shorthair");
    expect(fife.coat?.code).toBe("n");
    expect(fife.eye?.code).toBe("62");

    const tica = buildEmsCode({
      federation: "tica",
      breedCode: "MCO",
      coatCode: "ns 22",
      eyeCode: "64",
    });
    expect(tica.code).toBe("MCO ns 22"); // TICA omite escala 61-67
    expect(getBreedsForFederation("tica").some((b) => b.code === "MCO")).toBe(true);
  });

  it("filtra pelagens EMS por cor, padrão ou token", () => {
    const golden = filterEmsCoats("golden");
    expect(golden.some((c) => c.code === "ny 11")).toBe(true);
    const point = filterEmsCoats("ragdoll");
    expect(point.some((c) => c.code === "a 03 33")).toBe(true);
  });

  it("calcula COI pela Fórmula de Sewall Wright para meios-irmãos (12,5%) e primos (3,13%)", () => {
    // Meios-irmãos (mesmo pai 'Thor' na G1 de ambos): (1/2)^(1+1+1) = 1/8 = 12.5%
    const halfSiblings = calculateCOI(
      { name: "Apolo", s: "Thor", d: "Luna" },
      { name: "Athena", s: "Thor", d: "Maya" }
    );
    expect(halfSiblings.coiPercent).toBe(12.5);
    expect(halfSiblings.riskLevel).toBe("alto");
    expect(halfSiblings.commonAncestors[0].name).toBe("Thor");

    // Avô paterno comum ('Zeus' na G2 de ambos): (1/2)^(2+2+1) = 1/32 = 3.125% -> 3.13%
    const cousins = calculateCOI(
      { name: "Apolo", s: "Thor", d: "Luna", ss: "Zeus" },
      { name: "Athena", s: "Loki", d: "Maya", ss: "Zeus" }
    );
    expect(cousins.coiPercent).toBe(3.13);
    expect(cousins.riskLevel).toBe("baixo");
  });

  it("simula acasalamento com alerta genético, COI e previsão de parto", () => {
    const sim = simulateMating({
      species: "felino",
      sireName: "Apolo",
      damName: "Athena",
      sireBreed: "British Shorthair",
      damBreed: "British Shorthair",
      sireEms: "BSH n 62",
      damEms: "BSH a 62",
      sirePedigree: { s: "Thor", ss: "Zeus" },
      damPedigree: { s: "Loki", ss: "Zeus" },
      matingDate: new Date(2026, 0, 1),
    });

    expect(sim.gestationDays).toBe(65);
    expect(sim.expectedBirthDateIso).toBe("2026-03-07");
    expect(sim.coi.coiPercent).toBe(3.13);
    expect(sim.sameBreed).toBe(true);
    expect(sim.compatibilityScore).toBeGreaterThanOrEqual(80);
  });

  it("gera calendário reprodutivo e planejador de ninhada com marcos e semana atual", () => {
    const plan = buildLitterPlan({
      species: "canino",
      matingDate: new Date(2026, 0, 1),
      today: new Date(2026, 0, 29), // dia 28 -> semana 4
    });

    expect(plan.gestationDays).toBe(63);
    expect(plan.expectedBirthDateIso).toBe("2026-03-05");
    expect(plan.currentDay).toBe(28);
    expect(plan.currentWeek).toBe(4);
    expect(plan.milestones.length).toBeGreaterThanOrEqual(6);
  });
});
