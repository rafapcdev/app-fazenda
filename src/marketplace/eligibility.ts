import { getSpeciesInfo } from "../domain/species";
import type { AnimalHealthSummary, EligibilityResult } from "./types";

export const ALLOWED_MARKETPLACE_SPECIES = new Set([
  "bovino",
  "bubalino",
  "equino",
  "suino",
  "ovino",
  "caprino",
  "canino",
  "felino",
  "ave",
  "pato",
  "coelho",
  "abelha",
]);

const PET_COMPANION_SPECIES = new Set(["canino", "felino"]);
const GTA_PRODUCTION_SPECIES = new Set([
  "bovino",
  "bubalino",
  "equino",
  "suino",
  "ovino",
  "caprino",
]);

function parseAnyDate(input: unknown): Date | null {
  if (!input) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof (input as any)?.toDate === "function") {
    const d = (input as any).toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  }
  const str = String(input).trim();
  if (!str) return null;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    const [dd, mm, yyyy] = str.split("/").map(Number);
    const d = new Date(yyyy, mm - 1, dd);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(str.length === 10 ? `${str}T12:00:00` : str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function diffDays(later: Date, earlier: Date): number {
  const a = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate());
  const b = Date.UTC(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
  return Math.floor((a - b) / 86400000);
}

/**
 * Camada 1 da Blindagem Sanitária FarmCare (espelha `SanitaryEligibilityService.cs`):
 * bloqueia publicação de animais em tratamento, com carência ativa, sem foto,
 * filhotes abaixo da idade mínima (60d), sem vacina/vermífugo ou fauna silvestre (IBAMA).
 */
export function evaluateAnimalMarketplaceEligibility(
  animal: Record<string, any> | null | undefined,
  options: {
    vetCrmvNumber?: string;
    referenceDate?: Date;
  } = {}
): EligibilityResult {
  const refDate = options.referenceDate || new Date();
  const blocks: string[] = [];
  const warnings: string[] = [];

  if (!animal) {
    return {
      eligible: false,
      trustTier: null,
      guaranteeWindowDays: 3,
      requiresGtaNotice: false,
      blockingReasons: ["Selecione um animal válido do plantel para publicar."],
      warnings: [],
    };
  }

  const speciesId = String(animal.especie || "").trim().toLowerCase();
  if (!speciesId || !ALLOWED_MARKETPLACE_SPECIES.has(speciesId)) {
    blocks.push(
      "Espécie não permitida no Marketplace (fauna silvestre ou não catalogada é bloqueada por conformidade IBAMA)."
    );
  }

  if (animal.status === "obito") {
    blocks.push("Animais com registro de óbito não podem ser anunciados.");
  }

  if (!String(animal.fotoUri || "").trim()) {
    blocks.push(
      "Foto obrigatória: edite o animal para tirar uma foto ou escolher da galeria antes de publicar."
    );
  }

  const diseases: any[] = Array.isArray(animal.historicoDoencas)
    ? animal.historicoDoencas
    : [];
  const activeDiseases = diseases.filter(
    (d) => String(d?.status || "").toLowerCase() === "em_tratamento"
  );
  if (activeDiseases.length > 0) {
    blocks.push(
      `Publicação bloqueada: animal possui doença em tratamento no prontuário (${activeDiseases
        .map((d) => d.nome || "Ocorrência")
        .join(", ")}).`
    );
  }

  const medications: any[] = Array.isArray(animal.historicoMedicamentos)
    ? animal.historicoMedicamentos
    : [];
  const activeWithdrawals = medications.filter((m) => {
    const carencia = Number(m?.carenciaDias) || 0;
    if (carencia <= 0) return false;
    const appDate = parseAnyDate(m?.dataAplicacao);
    if (!appDate) return false;
    const elapsed = diffDays(refDate, appDate);
    return elapsed < carencia;
  });

  if (activeWithdrawals.length > 0) {
    blocks.push(
      `Publicação bloqueada: período de carência sanitária ativo (${activeWithdrawals
        .map((m) => `${m.remedio || "Medicamento"} (${m.carenciaDias}d)`)
        .join(", ")}).`
    );
  }

  const isPet = PET_COMPANION_SPECIES.has(speciesId);
  if (isPet) {
    const birth = parseAnyDate(animal.dataNacimento);
    if (!birth) {
      blocks.push(
        "Informe a data de nascimento do animal para validar a idade mínima de 60 dias."
      );
    } else {
      const ageDays = diffDays(refDate, birth);
      if (ageDays < 60) {
        blocks.push(
          `Filhote com ${Math.max(0, ageDays)} dia(s): a idade mínima sanitária para anunciar cães e gatos é de 60 dias.`
        );
      }
    }

    if (medications.length === 0) {
      blocks.push(
        "Cães e gatos exigem ao menos 1 registro de vacina ou vermífugo aplicado no Prontuário antes de anunciar."
      );
    }
  }

  const requiresGtaNotice = GTA_PRODUCTION_SPECIES.has(speciesId);
  if (requiresGtaNotice) {
    warnings.push(
      "Transporte desta espécie exige emissão de GTA (Guia de Trânsito Animal — MAPA) pelo criador."
    );
  }

  const crmvClean = String(options.vetCrmvNumber || "").trim();
  const isGold = crmvClean.length >= 4;
  if (!isGold) {
    warnings.push(
      "Informe o CRMV de um Médico Veterinário responsável pelo atestado de saúde para conquistar o Selo Ouro."
    );
  }

  const guaranteeWindowDays = isPet ? 7 : 3;

  return {
    eligible: blocks.length === 0,
    trustTier: blocks.length === 0 ? (isGold ? "gold_crmv" : "basic") : null,
    guaranteeWindowDays,
    requiresGtaNotice,
    blockingReasons: blocks,
    warnings,
  };
}

/**
 * Monta o resumo sanitário anonimizado (zero PII do dono) exibido nos cards do Marketplace.
 */
export function buildAnonymizedHealthSummary(
  animal: Record<string, any>,
  vetCrmvNumber?: string,
  referenceDate: Date = new Date()
): AnimalHealthSummary {
  const sp = getSpeciesInfo(animal?.especie);
  const birth = parseAnyDate(animal?.dataNacimento);
  const ageDays = birth ? Math.max(0, diffDays(referenceDate, birth)) : null;
  const diseases: any[] = Array.isArray(animal?.historicoDoencas)
    ? animal.historicoDoencas
    : [];
  const medications: any[] = Array.isArray(animal?.historicoMedicamentos)
    ? animal.historicoMedicamentos
    : [];
  const aiAnalyses: any[] = Array.isArray(animal?.historicoAnalisesIa)
    ? animal.historicoAnalisesIa
    : [];

  const crmvClean = String(vetCrmvNumber || "").trim();
  const speciesId = String(animal?.especie || "").toLowerCase();

  return {
    speciesLabel: sp.label,
    breed: String(animal?.raca || "").trim() || "Raça não informada",
    ageDays,
    emsCode: animal?.codigoEms ? String(animal.codigoEms).trim() : undefined,
    vaccinesAndMedsCount: medications.length,
    curedDiseasesCount: diseases.filter((d) => d?.status === "recuperado").length,
    aiAnalysesCount: aiAnalyses.length,
    hasVetCertificate: crmvClean.length >= 4,
    vetCrmvNumber: crmvClean.length >= 4 ? crmvClean : undefined,
    requiresGtaNotice: GTA_PRODUCTION_SPECIES.has(speciesId),
  };
}

/**
 * Extrai cidade e UF de strings como "Rua Wilson Teixeira Barbosa, Itaipuaçu, Maricá - RJ".
 */
export function extractCityStateFromAddress(address?: string | null): {
  city: string;
  state: string;
} {
  const raw = String(address || "").trim();
  if (!raw) return { city: "Maricá", state: "RJ" };

  const dashMatch = raw.match(/([^,\-]+)\s*[-/]\s*([A-Za-z]{2})\s*$/);
  if (dashMatch) {
    return {
      city: dashMatch[1].trim(),
      state: dashMatch[2].trim().toUpperCase(),
    };
  }

  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return { city: parts[parts.length - 1], state: "" };
  }

  return { city: raw.slice(0, 60), state: "" };
}
