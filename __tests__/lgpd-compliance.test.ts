jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>([
    ["k1", "v1"],
    ["k2", "v2"],
  ]);
  return {
    getAllKeys: jest.fn(async () => Array.from(store.keys())),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((k) => store.delete(k));
    }),
  };
});

import {
  PRIVACY_POLICY_SECTIONS,
  PRIVACY_POLICY_VERSION,
  buildConsentMetadata,
  buildUserPortabilityExportJson,
  getDpoContact,
  purgeLocalDeviceData,
} from "../src/privacy/lgpd";

describe("Adequação LGPD — Consentimento, Portabilidade, DPO e Exclusão Local", () => {
  it("gera metadados de consentimento versionados com timestamp ISO", () => {
    const fixedDate = new Date("2026-11-29T15:00:00.000Z");
    const consent = buildConsentMetadata(fixedDate);

    expect(consent.privacyPolicyVersion).toBe(PRIVACY_POLICY_VERSION);
    expect(consent.consentAcceptedAt).toBe("2026-11-29T15:00:00.000Z");
    expect(consent.thirdPartyNoticeAccepted).toBe(true);
  });

  it("inclui todas as seções obrigatórias da Política de Privacidade (incl. transferência internacional e DPO)", () => {
    const fullText = PRIVACY_POLICY_SECTIONS.map((s) => `${s.title} ${s.body}`).join(" ");
    expect(fullText).toContain("Transferência Internacional");
    expect(fullText).toContain("Google Firebase");
    expect(fullText).toContain("Meta Platforms");
    expect(fullText).toContain("DPO");
    expect(fullText).toContain("Art. 18");
    expect(getDpoContact().responseSlaDays).toBe(15);
  });

  it("gera JSON válido de Portabilidade de Dados Pessoais (Art. 18, V)", () => {
    const raw = buildUserPortabilityExportJson({
      user: { uid: "uid-lgpd", email: "titular@fazenda.com.br", displayName: "Rafael" },
      firestoreUserData: {
        nome: "Rafael",
        email: "titular@fazenda.com.br",
        privacyPolicyVersion: "1.0.0",
        consentAcceptedAt: "2026-11-29T15:00:00.000Z",
        fazendas: [{ id: "f1", nome: "Fazenda Sul" }],
        animais: [{ id: "a1", nome: "Mimosa" }],
      },
    });

    const parsed = JSON.parse(raw);
    expect(parsed.schema).toBe("farmcare.lgpd.portability.v1");
    expect(parsed.titular.uid).toBe("uid-lgpd");
    expect(parsed.titular.email).toBe("titular@fazenda.com.br");
    expect(parsed.dadosOperacionais.fazendas).toHaveLength(1);
    expect(parsed.dadosOperacionais.animais).toHaveLength(1);
  });

  it("limpa armazenamento local do aparelho no fluxo de eliminação de conta", async () => {
    const result = await purgeLocalDeviceData();
    expect(result.clearedAsyncStorage).toBe(true);
  });
});
