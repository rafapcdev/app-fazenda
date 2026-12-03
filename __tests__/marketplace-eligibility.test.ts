jest.mock("../firebase/firebaseConfig", () => ({ db: {} }));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  deleteDoc: jest.fn(),
  doc: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  where: jest.fn(),
}));

import {
  buildAnonymizedHealthSummary,
  evaluateAnimalMarketplaceEligibility,
  extractCityStateFromAddress,
} from "../src/marketplace/eligibility";
import {
  buildMarketplaceWhatsAppMessage,
  filterAndSortListings,
} from "../src/marketplace/marketplaceService";
import type { MarketplaceListing } from "../src/marketplace/types";

describe("FarmCare Marketplace — Blindagem Sanitária & Vitrine (Etapa 1)", () => {
  const refDate = new Date("2026-12-02T12:00:00Z");

  it("bloqueia animal com doença em tratamento e libera quando recuperado", () => {
    const sickDog = {
      id: "c1",
      nome: "Thor",
      especie: "canino",
      raca: "American Bully",
      fotoUri: "data:image/jpeg;base64,/9j/4AAQ",
      dataNacimento: "2026-08-01",
      historicoDoencas: [{ nome: "Otite", status: "em_tratamento" }],
      historicoMedicamentos: [{ remedio: "V10", dataAplicacao: "2026-10-15", carenciaDias: 0 }],
    };

    const blocked = evaluateAnimalMarketplaceEligibility(sickDog, { referenceDate: refDate });
    expect(blocked.eligible).toBe(false);
    expect(blocked.blockingReasons.join(" ")).toContain("doença em tratamento");

    const curedDog = {
      ...sickDog,
      historicoDoencas: [{ nome: "Otite", status: "recuperado" }],
    };
    const ok = evaluateAnimalMarketplaceEligibility(curedDog, { referenceDate: refDate });
    expect(ok.eligible).toBe(true);
    expect(ok.trustTier).toBe("basic");
    expect(ok.guaranteeWindowDays).toBe(7);
  });

  it("bloqueia animal com período de carência sanitária ativo e libera após expirar", () => {
    const cowActiveCarencia = {
      id: "b1",
      nome: "Mimosa",
      especie: "bovino",
      raca: "Girolando",
      fotoUri: "data:image/jpeg;base64,/9j/4AAQ",
      historicoMedicamentos: [
        { remedio: "Oxitetraciclina", dataAplicacao: "2026-11-28", carenciaDias: 10 },
      ],
    };

    const blocked = evaluateAnimalMarketplaceEligibility(cowActiveCarencia, {
      referenceDate: refDate,
    });
    expect(blocked.eligible).toBe(false);
    expect(blocked.blockingReasons.join(" ")).toContain("carência sanitária");

    const cowClear = {
      ...cowActiveCarencia,
      historicoMedicamentos: [
        { remedio: "Oxitetraciclina", dataAplicacao: "2026-11-01", carenciaDias: 10 },
      ],
    };
    const ok = evaluateAnimalMarketplaceEligibility(cowClear, {
      referenceDate: refDate,
      vetCrmvNumber: "CRMV-RJ 9988",
    });
    expect(ok.eligible).toBe(true);
    expect(ok.trustTier).toBe("gold_crmv");
    expect(ok.guaranteeWindowDays).toBe(3);
    expect(ok.requiresGtaNotice).toBe(true);
  });

  it("bloqueia filhotes < 60 dias, sem foto, sem vacina e fauna silvestre (IBAMA)", () => {
    const newborn = {
      id: "p1",
      nome: "Baby",
      especie: "canino",
      fotoUri: "",
      dataNacimento: "2026-11-10",
      historicoMedicamentos: [],
    };
    const petBlock = evaluateAnimalMarketplaceEligibility(newborn, { referenceDate: refDate });
    expect(petBlock.eligible).toBe(false);
    expect(petBlock.blockingReasons.length).toBeGreaterThanOrEqual(3);

    const wildlife = {
      id: "w1",
      nome: "Arara",
      especie: "arara_azul",
      fotoUri: "data:image/jpeg;base64,/9j/4AAQ",
    };
    const ibamaBlock = evaluateAnimalMarketplaceEligibility(wildlife, { referenceDate: refDate });
    expect(ibamaBlock.eligible).toBe(false);
    expect(ibamaBlock.blockingReasons.join(" ")).toContain("IBAMA");
  });

  it("gera resumo sanitário anonimizado (zero PII) e extrai cidade/UF", () => {
    const summary = buildAnonymizedHealthSummary(
      {
        especie: "felino",
        raca: "Maine Coon",
        codigoEms: "MCO n 22",
        dataNacimento: "2026-06-01",
        proprietario: "Sigilo Total",
        email: "privado@teste.com",
        historicoMedicamentos: [{ remedio: "V4" }],
        historicoDoencas: [{ nome: "Gripe", status: "recuperado" }],
      },
      "CRMV-RJ 4455",
      refDate
    );

    expect(JSON.stringify(summary)).not.toContain("privado@teste.com");
    expect(JSON.stringify(summary)).not.toContain("Sigilo Total");
    expect(summary.hasVetCertificate).toBe(true);
    expect(summary.vaccinesAndMedsCount).toBe(1);
    expect(summary.curedDiseasesCount).toBe(1);
    expect(summary.emsCode).toBe("MCO n 22");

    expect(extractCityStateFromAddress("Rua Wilson, Itaipuaçu, Maricá - RJ")).toEqual({
      city: "Maricá",
      state: "RJ",
    });
  });

  it("filtra por Mumbuca/categoria, prioriza Selo Ouro CRMV e gera aviso Mumbuca no WhatsApp", () => {
    const items: MarketplaceListing[] = [
      {
        id: "1",
        ownerId: "u1",
        farmId: "f1",
        farmName: "Canil A",
        category: "animal",
        title: "American Bully Standard",
        description: "",
        priceBrl: 3500,
        unitLabel: "unid.",
        acceptsMumbuca: false,
        trustTier: "basic",
        guaranteeWindowDays: 7,
        city: "Niterói",
        state: "RJ",
        whatsapp: "21999990000",
        status: "active",
        createdAt: "2026-12-02T10:00:00Z",
        updatedAt: "2026-12-02T10:00:00Z",
      },
      {
        id: "2",
        ownerId: "u2",
        farmId: "f2",
        farmName: "Aviário Itaipuaçu",
        category: "derivado",
        title: "Ovos Caipiras (30 unid.)",
        description: "Colhidos hoje",
        priceBrl: 28,
        unitLabel: "pente",
        acceptsMumbuca: true,
        trustTier: "gold_crmv",
        guaranteeWindowDays: 3,
        city: "Maricá",
        state: "RJ",
        whatsapp: "21988887777",
        status: "active",
        createdAt: "2026-12-01T10:00:00Z",
        updatedAt: "2026-12-01T10:00:00Z",
      },
    ];

    const mumbucaOnly = filterAndSortListings(items, { onlyMumbuca: true });
    expect(mumbucaOnly.map((i) => i.id)).toEqual(["2"]);

    const sortedAll = filterAndSortListings(items, { category: "todos" });
    expect(sortedAll[0].id).toBe("2"); // gold_crmv primeiro

    const msg = buildMarketplaceWhatsAppMessage(items[1], true);
    expect(msg).toContain("Mumbuca Pay");
    expect(msg).toContain("Ovos Caipiras");
  });
});
