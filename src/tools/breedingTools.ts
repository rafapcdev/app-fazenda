import { getSpeciesInfo } from "../domain/species";

/**
 * Pedigree simplificado de 3 gerações para um reprodutor/matriz (até 14 ancestrais):
 * - s: Pai (Sire), d: Mãe (Dam)
 * - ss, sd: Avô/Avó paternos; ds, dd: Avô/Avó maternos
 * - sss, ssd, sds, sdd, dss, dsd, dds, ddd: Bisavós (opcional)
 */
export interface PedigreeInput {
  id?: string;
  name?: string;
  s?: string; // Pai
  d?: string; // Mãe
  ss?: string; // Avô paterno
  sd?: string; // Avó paterna
  ds?: string; // Avô materno
  dd?: string; // Avó materna
  sss?: string;
  ssd?: string;
  sds?: string;
  sdd?: string;
  dss?: string;
  dsd?: string;
  dds?: string;
  ddd?: string;
}

export interface CoiCommonAncestor {
  name: string;
  sireSideGenerations: number;
  damSideGenerations: number;
  contributionPct: number;
}

export interface CoiResult {
  coiPercent: number;
  riskLevel: "baixo" | "moderado" | "alto";
  riskLabel: string;
  recommendation: string;
  commonAncestors: CoiCommonAncestor[];
}

function normAncestor(value?: string): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Extrai mapa de caminhos ancestrais (path -> nome normalizado) para o lado do pai ou da mãe.
 * Cada caractere do path representa 1 geração acima do reprodutor/matriz.
 * Ex: "" = próprio reprodutor/matriz (n = 0), "s" = pai dele (n = 1), "ss" = avô paterno (n = 2).
 */
function extractPaths(ped: PedigreeInput): Array<{ path: string; name: string; rawName: string }> {
  const keys: Array<keyof PedigreeInput> = [
    "s",
    "d",
    "ss",
    "sd",
    "ds",
    "dd",
    "sss",
    "ssd",
    "sds",
    "sdd",
    "dss",
    "dsd",
    "dds",
    "ddd",
  ];

  const entries: Array<{ path: string; name: string; rawName: string }> = [];
  const selfNorm = normAncestor(ped.name);
  if (selfNorm) {
    entries.push({ path: "", name: selfNorm, rawName: String(ped.name || "").trim() });
  }

  for (const key of keys) {
    const raw = String(ped[key] || "").trim();
    const norm = normAncestor(raw);
    if (norm) {
      entries.push({ path: key, name: norm, rawName: raw });
    }
  }
  return entries;
}

/**
 * Calcula o Coeficiente de Consanguinidade (COI — Fórmula de Sewall Wright)
 * da ninhada resultante do acasalamento entre `sire` (reprodutor) e `dam` (matriz):
 *   F_X = Σ (1/2)^(n1 + n2 + 1)
 * onde n1 = gerações do reprodutor até o ancestral comum A, e n2 = gerações da matriz até A.
 * Filtra caminhos redundantes onde um ancestral já aparece em subcaminho mais próximo.
 */
export function calculateCOI(sire: PedigreeInput, dam: PedigreeInput): CoiResult {
  const sirePaths = extractPaths(sire);
  const damPaths = extractPaths(dam);

  // Agrupa por ancestral normalizado
  const sireByName = new Map<string, Array<{ path: string; rawName: string }>>();
  for (const p of sirePaths) {
    const list = sireByName.get(p.name) || [];
    list.push({ path: p.path, rawName: p.rawName });
    sireByName.set(p.name, list);
  }

  const damByName = new Map<string, Array<{ path: string; rawName: string }>>();
  for (const p of damPaths) {
    const list = damByName.get(p.name) || [];
    list.push({ path: p.path, rawName: p.rawName });
    damByName.set(p.name, list);
  }

  // Encontra ancestrais comuns presentes nos dois lados
  const matchedAncestors = new Set<string>();
  for (const name of sireByName.keys()) {
    if (damByName.has(name)) {
      matchedAncestors.add(name);
    }
  }

  let totalF = 0;
  const commonAncestors: CoiCommonAncestor[] = [];

  for (const ancName of matchedAncestors) {
    const sList = sireByName.get(ancName) || [];
    const dList = damByName.get(ancName) || [];

    for (const sp of sList) {
      for (const dp of dList) {
        // Verifica se há ancestral comum intermediário ao longo dos dois caminhos
        // (evita dupla contagem de bisavôs que já passam por um avô comum)
        const sPrefixes = getIntermediateAncestors(sp.path, sirePaths);
        const dPrefixes = getIntermediateAncestors(dp.path, damPaths);
        const sharesIntermediate = sPrefixes.some((x) => dPrefixes.includes(x));
        if (sharesIntermediate) continue;

        const n1 = sp.path.length;
        const n2 = dp.path.length;
        const contribution = Math.pow(0.5, n1 + n2 + 1);
        totalF += contribution;

        commonAncestors.push({
          name: sp.rawName || dp.rawName,
          sireSideGenerations: n1 + 1,
          damSideGenerations: n2 + 1,
          contributionPct: Number((contribution * 100).toFixed(2)),
        });
      }
    }
  }

  const coiPercent = Number(Math.min(100, totalF * 100).toFixed(2));

  let riskLevel: "baixo" | "moderado" | "alto" = "baixo";
  let riskLabel = "Baixo (Outcross seguro)";
  let recommendation =
    "Excelente diversidade genética para o acasalamento. Mantenha o registro dos pais e avós no plantel.";

  if (coiPercent >= 12.5) {
    riskLevel = "alto";
    riskLabel = "Alto (Consanguinidade elevada)";
    recommendation =
      "Atenção: COI acima de 12,5% aumenta o risco de concentração de genes recessivos. Recomenda-se buscar um outcross ou orientação genética especializada.";
  } else if (coiPercent >= 6.25) {
    riskLevel = "moderado";
    riskLabel = "Moderado (Linebreeding controlado)";
    recommendation =
      "Nível moderado de parentesco (6,25%–12,5%). Avalie exames genéticos de saúde (PKD, HCM, displasia) antes de confirmar o acasalamento.";
  }

  return {
    coiPercent,
    riskLevel,
    riskLabel,
    recommendation,
    commonAncestors,
  };
}

function getIntermediateAncestors(
  path: string,
  allPaths: Array<{ path: string; name: string }>
): string[] {
  const result: string[] = [];
  for (let len = 0; len < path.length; len++) {
    const prefix = path.slice(0, len);
    const found = allPaths.find((p) => p.path === prefix);
    if (found) result.push(found.name);
  }
  return result;
}

// ============================================================================
// SIMULADOR DE ACASALAMENTO (CÃES & GATOS)
// ============================================================================

export interface MatingSimulationInput {
  species: "canino" | "felino" | string;
  sireName: string;
  damName: string;
  sireBreed?: string;
  damBreed?: string;
  sireEms?: string;
  damEms?: string;
  sirePedigree?: PedigreeInput;
  damPedigree?: PedigreeInput;
  matingDate?: Date;
}

export interface MatingSimulationResult {
  coi: CoiResult;
  gestationDays: number;
  expectedBirthDateIso: string;
  sameBreed: boolean;
  compatibilityScore: number; // 0..100
  alerts: string[];
  highlights: string[];
}

function addDaysIso(baseDate: Date, days: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function simulateMating(input: MatingSimulationInput): MatingSimulationResult {
  const spInfo = getSpeciesInfo(input.species);
  const baseDate = input.matingDate || new Date();
  const expectedBirthDateIso = addDaysIso(baseDate, spInfo.gestationDays);

  const coi = calculateCOI(
    { name: input.sireName, ...(input.sirePedigree || {}) },
    { name: input.damName, ...(input.damPedigree || {}) }
  );

  const sb = String(input.sireBreed || "").trim().toLowerCase();
  const db = String(input.damBreed || "").trim().toLowerCase();
  const sameBreed = Boolean(sb && db ? sb === db : true);

  const alerts: string[] = [];
  const highlights: string[] = [];

  if (coi.riskLevel === "alto") {
    alerts.push(`COI elevado (${coi.coiPercent}%): evite cruzar parentes próximos sem avaliação veterinária.`);
  } else if (coi.riskLevel === "moderado") {
    alerts.push(`Linebreeding moderado (${coi.coiPercent}%): valide testes genéticos da raça.`);
  } else {
    highlights.push(`COI saudável (${coi.coiPercent}%): boa variabilidade genética esperada.`);
  }

  if (!sameBreed && sb && db) {
    alerts.push(
      `Raças distintas (${input.sireBreed} × ${input.damBreed}): verifique se o cruzamento é permitido pela federação/clube.`
    );
  } else if (sb) {
    highlights.push(`Mesma raça (${input.sireBreed}): padrão consistente para registro de ninhada.`);
  }

  if (input.sireEms && input.damEms) {
    highlights.push(`Combinação EMS: ${input.sireEms} × ${input.damEms}.`);
    const bothFold =
      input.sireEms.toUpperCase().startsWith("SFL") ||
      input.sireEms.toUpperCase().startsWith("SFS");
    if (
      bothFold &&
      (input.damEms.toUpperCase().startsWith("SFL") ||
        input.damEms.toUpperCase().startsWith("SFS"))
    ) {
      alerts.push("ALERTA GENÉTICO: nunca cruze dois gatos Scottish Fold (risco severo de osteocondrodisplasia).");
    }
  }

  let score = 95;
  if (coi.riskLevel === "alto") score -= 45;
  else if (coi.riskLevel === "moderado") score -= 18;
  if (!sameBreed) score -= 20;
  score = Math.max(10, Math.min(100, score));

  return {
    coi,
    gestationDays: spInfo.gestationDays,
    expectedBirthDateIso,
    sameBreed,
    compatibilityScore: score,
    alerts,
    highlights,
  };
}

// ============================================================================
// CALENDÁRIO REPRODUTIVO & PLANEJADOR DE NINHADA (CHECKLIST SEMANA A SEMANA)
// ============================================================================

export interface LitterMilestone {
  id: string;
  week: number;
  dayOffset: number;
  dateIso: string;
  title: string;
  description: string;
  category: "exame" | "nutricao" | "parto" | "divulgacao";
}

export interface LitterPlanResult {
  species: string;
  speciesLabel: string;
  gestationDays: number;
  matingDateIso: string;
  expectedBirthDateIso: string;
  birthWindowStartIso: string;
  birthWindowEndIso: string;
  currentDay: number;
  currentWeek: number;
  progressPct: number;
  milestones: LitterMilestone[];
}

export function buildLitterPlan(params: {
  species: string;
  matingDate: Date;
  today?: Date;
}): LitterPlanResult {
  const spInfo = getSpeciesInfo(params.species);
  const totalDays = spInfo.gestationDays;
  const mating = new Date(
    params.matingDate.getFullYear(),
    params.matingDate.getMonth(),
    params.matingDate.getDate()
  );
  const now = params.today || new Date();
  const todayClean = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffDays = Math.floor((todayClean.getTime() - mating.getTime()) / 86400000);
  const currentDay = Math.max(0, Math.min(totalDays, diffDays));
  const currentWeek = Math.max(1, Math.ceil(Math.max(1, currentDay) / 7));
  const progressPct = Number(((currentDay / Math.max(1, totalDays)) * 100).toFixed(0));

  const pctDay = (ratio: number) => Math.max(1, Math.round(totalDays * ratio));

  const milestones: LitterMilestone[] = [
    {
      id: "m1_cobertura",
      week: 1,
      dayOffset: 0,
      dateIso: addDaysIso(mating, 0),
      title: "Acasalamento / Cobertura registrada",
      description: "Anote reprodutor, matriz, COI e código EMS (se gatil) no histórico do plantel.",
      category: "exame",
    },
    {
      id: "m2_nidacao",
      week: Math.max(2, Math.ceil(pctDay(0.25) / 7)),
      dayOffset: pctDay(0.25),
      dateIso: addDaysIso(mating, pctDay(0.25)),
      title: "Nidação e cuidados iniciais",
      description: "Evite estresse, medicamentos não prescritos e mantenha hidratação reforçada.",
      category: "nutricao",
    },
    {
      id: "m3_ultrassom",
      week: Math.max(4, Math.ceil(pctDay(0.45) / 7)),
      dayOffset: pctDay(0.45),
      dateIso: addDaysIso(mating, pctDay(0.45)),
      title: "Ultrassonografia — Confirmação de gestação",
      description: "Janela ideal para confirmar prenhez e viabilidade embrionária com o veterinário.",
      category: "exame",
    },
    {
      id: "m4_nutricao",
      week: Math.max(6, Math.ceil(pctDay(0.65) / 7)),
      dayOffset: pctDay(0.65),
      dateIso: addDaysIso(mating, pctDay(0.65)),
      title: "Reforço nutricional & lista de interessados",
      description: "Transição gradual para dieta de gestante/filhote e abertura de pré-reserva na loja do criador.",
      category: "nutricao",
    },
    {
      id: "m5_ninho_raiox",
      week: Math.max(7, Math.ceil(pctDay(0.84) / 7)),
      dayOffset: pctDay(0.84),
      dateIso: addDaysIso(mating, pctDay(0.84)),
      title: "Raio-X (contagem) & preparação do ninho",
      description: "Monte a caixa de parto/maternidade em local calmo, aquecido e higienizado.",
      category: "parto",
    },
    {
      id: "m6_parto",
      week: Math.ceil(totalDays / 7),
      dayOffset: totalDays,
      dateIso: addDaysIso(mating, totalDays),
      title: "Data prevista do parto / nascimento",
      description: "Monitore sinais de trabalho de parto, pese os filhotes ao nascer e monte o mapa da ninhada.",
      category: "parto",
    },
    {
      id: "m7_mapa_divulgacao",
      week: Math.ceil((totalDays + 21) / 7),
      dayOffset: totalDays + 21,
      dateIso: addDaysIso(mating, totalDays + 21),
      title: "Mapa de ninhada (EMS/pedigree) & divulgação",
      description: "Registre pelagem/EMS de cada filhote, primeira vermifugação e publique na vitrine do criador.",
      category: "divulgacao",
    },
  ];

  return {
    species: spInfo.id,
    speciesLabel: spInfo.label,
    gestationDays: totalDays,
    matingDateIso: addDaysIso(mating, 0),
    expectedBirthDateIso: addDaysIso(mating, totalDays),
    birthWindowStartIso: addDaysIso(mating, Math.max(1, totalDays - 3)),
    birthWindowEndIso: addDaysIso(mating, totalDays + 3),
    currentDay,
    currentWeek,
    progressPct,
    milestones,
  };
}
