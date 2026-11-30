// ============================================================================
// Normas Oficiais & Calculadoras Técnicas por Espécie (Pesquisadas na Web)
// Fontes: CBKC/FCI, ABCZ (EPMURAS/ECC), ABCCMM/ABQM, FAMACHA (UDESC/UFPR),
//         Incubação Avícola, ABCS (Suínos), CBA/SEBRAE (Apicultura), ACBC (Coelhos)
// ============================================================================

function addDaysIso(baseDate: Date, days: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ============================================================================
// 1. CÃES — GRUPOS OFICIAIS FCI / CBKC (1 A 10 + GRUPO 11 CBKC BRASIL)
// ============================================================================

export interface DogFciGroup {
  group: number;
  code: string;
  name: string;
  functionDesc: string;
  breeds: string[];
  exclusiveCbkc?: boolean;
}

export const DOG_FCI_GROUPS: DogFciGroup[] = [
  {
    group: 1,
    code: "FCI-G1",
    name: "Grupo 1 — Cães Pastores e Boiadeiros",
    functionDesc: "Conduzir, gerenciar e proteger rebanhos (exceto boiadeiros suíços).",
    breeds: ["Pastor Alemão", "Border Collie", "Pastor Belga Malinois", "Australian Cattle Dog", "Collie", "Welsh Corgi"],
  },
  {
    group: 2,
    code: "FCI-G2",
    name: "Grupo 2 — Pinschers, Schnauzers, Molossos e Boiadeiros Suíços",
    functionDesc: "Guarda, defesa, utilidade e tração.",
    breeds: ["Rottweiler", "Dobermann", "Boxer", "Fila Brasileiro", "Dogo Argentino", "Buldogue Inglês", "Schnauzer", "Pinscher Miniatura", "Bernese", "Dogue Alemão"],
  },
  {
    group: 3,
    code: "FCI-G3",
    name: "Grupo 3 — Terriers",
    functionDesc: "Caça de toca, guarda de alerta e companhia ativa.",
    breeds: ["Terrier Brasileiro (Fox Paulistinha)", "Bull Terrier", "American Staffordshire Terrier", "Jack Russell Terrier", "Yorkshire Terrier", "West Highland White Terrier"],
  },
  {
    group: 4,
    code: "FCI-G4",
    name: "Grupo 4 — Dachshunds (Teckel)",
    functionDesc: "Caça em tocas (variedades Pelo Liso, Duro e Longo; Standard, Miniatura e Kaninchen).",
    breeds: ["Dachshund Standard", "Dachshund Miniatura", "Dachshund Kaninchen"],
  },
  {
    group: 5,
    code: "FCI-G5",
    name: "Grupo 5 — Spitz e Cães do Tipo Primitivo",
    functionDesc: "Cães nórdicos de trenó, guarda, caça ou linhagens primitivas.",
    breeds: ["Spitz Alemão (Lulu da Pomerânia)", "Husky Siberiano", "Akita", "Samoieda", "Chow Chow", "Malamute do Alasca", "Basenji"],
  },
  {
    group: 6,
    code: "FCI-G6",
    name: "Grupo 6 — Sabujos e Rastreadores",
    functionDesc: "Rastreamento pelo faro a longas distâncias.",
    breeds: ["Beagle", "Basset Hound", "Dálmata", "Bloodhound", "Rhodesian Ridgeback"],
  },
  {
    group: 7,
    code: "FCI-G7",
    name: "Grupo 7 — Cães de Aponte",
    functionDesc: "Localizar e apontar caça de pena.",
    breeds: ["Pointer Inglês", "Braco Alemão", "Weimaraner", "Setter Irlandês", "Setter Inglês"],
  },
  {
    group: 8,
    code: "FCI-G8",
    name: "Grupo 8 — Retrievers, Levantadores e Cães de Água",
    functionDesc: "Recolher e trazer caça (terra e água) e excelente cão de trabalho/família.",
    breeds: ["Golden Retriever", "Labrador Retriever", "Cocker Spaniel Inglês", "Cocker Spaniel Americano", "Cão de Água Português"],
  },
  {
    group: 9,
    code: "FCI-G9",
    name: "Grupo 9 — Cães de Companhia",
    functionDesc: "Criados especificamente para companhia humana.",
    breeds: ["Bulldog Francês", "Shih-Tzu", "Poodle", "Pug", "Maltês", "Chihuahua", "Cavalier King Charles Spaniel", "Bichon Frisé"],
  },
  {
    group: 10,
    code: "FCI-G10",
    name: "Grupo 10 — Galgos e Lebreiros",
    functionDesc: "Caça à vista, velocidade e estrutura atlética.",
    breeds: ["Whippet", "Greyhound", "Galgo Afegão", "Saluki"],
  },
  {
    group: 11,
    code: "CBKC-G11",
    name: "Grupo 11 — Raças com Reconhecimento Nacional (CBKC)",
    functionDesc: "Raças com pedigree emitido pela CBKC no Brasil fora da lista definitiva da FCI.",
    breeds: ["American Bully", "American Pit Bull Terrier", "Ovelheiro Gaúcho", "Buldogue Campeiro"],
    exclusiveCbkc: true,
  },
];

export function classifyDogBreed(query: string): {
  group: DogFciGroup;
  matchedBreed: string;
  pedigreeTag: string;
} | null {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return null;
  for (const grp of DOG_FCI_GROUPS) {
    const found = grp.breeds.find((b) => b.toLowerCase().includes(q));
    if (found) {
      return {
        group: grp,
        matchedBreed: found,
        pedigreeTag: `${grp.code} • ${found}`,
      };
    }
  }
  return null;
}

// ============================================================================
// 2. BOVINOS & BÚFALOS — ABCZ EPMURAS + ECC (ESCALA 1–9)
// ============================================================================

export interface EpmurasScores {
  E: number; // 1..6 Estrutura Corporal
  P: number; // 1..6 Precocidade
  M: number; // 1..6 Musculosidade
  U: number; // 1..6 Umbigo
  R: number; // 1..4 Característica Racial
  A: number; // 1..4 Aprumos
  S: number; // 1..4 Sexualidade
}

export interface EpmurasResult {
  code: string;
  totalPoints: number;
  maxPoints: number;
  scorePercent: number;
  classification: "Elite / Doador" | "Muito Bom" | "Bom / Comercial" | "Regular / Revisar";
}

export function evaluateEpmuras(scores: EpmurasScores): EpmurasResult {
  const clamp = (v: number, max: number) => Math.max(1, Math.min(max, Math.round(v || 1)));
  const E = clamp(scores.E, 6);
  const P = clamp(scores.P, 6);
  const M = clamp(scores.M, 6);
  const U = clamp(scores.U, 6);
  const R = clamp(scores.R, 4);
  const A = clamp(scores.A, 4);
  const S = clamp(scores.S, 4);

  const totalPoints = E + P + M + U + R + A + S;
  const maxPoints = 36;
  const scorePercent = Number(((totalPoints / maxPoints) * 100).toFixed(1));
  const code = `E${E} P${P} M${M} U${U} R${R} A${A} S${S}`;

  let classification: EpmurasResult["classification"] = "Regular / Revisar";
  if (scorePercent >= 85) classification = "Elite / Doador";
  else if (scorePercent >= 70) classification = "Muito Bom";
  else if (scorePercent >= 55) classification = "Bom / Comercial";

  return { code, totalPoints, maxPoints, scorePercent, classification };
}

export const BOVINE_ECC_SCALE = [
  { score: 1, label: "1 — Extremamente Magra", status: "critico", note: "Esqueleto aparente; urgência nutricional." },
  { score: 2, label: "2 — Muito Magra", status: "critico", note: "Coluna em serrote; bloqueio reprodutivo." },
  { score: 3, label: "3 — Magra", status: "atencao", note: "Costelas visíveis; baixo retorno ao cio." },
  { score: 4, label: "4 — Moderada-Baixa", status: "atencao", note: "Abaixo do ideal para parição." },
  { score: 5, label: "5 — Moderada (Ideal)", status: "ideal", note: "Ponto alvo ideal ao parto e estação de monta." },
  { score: 6, label: "6 — Boa (Ideal)", status: "ideal", note: "Excelente reserva energética para lactação." },
  { score: 7, label: "7 — Gorda", status: "atencao", note: "Depósitos visíveis na inserção da cauda." },
  { score: 8, label: "8 — Muito Gorda", status: "atencao", note: "Risco metabólico e maior custo alimentar." },
  { score: 9, label: "9 — Obesa", status: "critico", note: "Risco de distocia (parto difícil) e queda de fertilidade." },
];

// ============================================================================
// 3. EQUINOS — RESENHA OFICIAL DE PELAGENS (ABCCMM / ABQM / ABCCC)
// ============================================================================

export const EQUINE_ASSOCIATIONS = [
  { id: "abccmm", name: "ABCCMM (Mangalarga Marchador)", note: "Aceita quase todas as pelagens, exceto cremelo pura." },
  { id: "abqm", name: "ABQM (Quarto de Milha)", note: "Stud book oficial: Alazã, Baia, Castanha, Preta, Tordilha, Rosilha, Lobuna, Palomina, Zaina." },
  { id: "abccc", name: "ABCCC (Cavalo Crioulo)", note: "Padrão sul-americano para resenha descritiva e gráfica." },
];

export const EQUINE_COATS = [
  { id: "alaza", label: "Alazã", group: "Simples Uniforme" },
  { id: "alaza_tostada", label: "Alazã Tostada", group: "Simples Uniforme" },
  { id: "preta", label: "Preta", group: "Simples Uniforme" },
  { id: "castanha", label: "Castanha", group: "Extremidades Pretas" },
  { id: "baia", label: "Baia (com lista de burro)", group: "Extremidades Pretas" },
  { id: "palomina", label: "Baia Amarilha / Palomina", group: "Diluída" },
  { id: "zaina", label: "Zaina", group: "Escura" },
  { id: "tordilha", label: "Tordilha", group: "Composta" },
  { id: "rosilha", label: "Rosilha", group: "Composta" },
  { id: "lobuna", label: "Lobuna", group: "Composta" },
  { id: "pampa", label: "Pampa (Tobiano / Overo)", group: "Conjugada / Pintada" },
  { id: "appaloosa", label: "Apalusa (Appaloosa)", group: "Conjugada / Pintada" },
  { id: "cremelo", label: "Cremelo", group: "Diluída Dupla" },
];

export const EQUINE_HEAD_MARKS = [
  "Sem particularidades na cabeça",
  "Estrela na fronte",
  "Estrela prolongada / Filete",
  "Frente aberta",
  "Bebe-em-branco (lábios)",
];

export const EQUINE_LEG_MARKS = [
  "Sem calçamentos",
  "Princípio de calçamento (coroa)",
  "Baixo calçado (quartela/boleto)",
  "Médio calçado (canela)",
  "Alto calçado (até joelho/jarrete)",
];

export function buildEquineResenha(params: {
  associationId: string;
  coatId: string;
  headMark: string;
  legMark: string;
}): { code: string; warning: string | null } {
  const assoc =
    EQUINE_ASSOCIATIONS.find((a) => a.id === params.associationId) || EQUINE_ASSOCIATIONS[0];
  const coat = EQUINE_COATS.find((c) => c.id === params.coatId) || EQUINE_COATS[0];
  const warning =
    assoc.id === "abccmm" && coat.id === "cremelo"
      ? "Atenção ABCCMM: o regulamento da raça Mangalarga Marchador não aceita pelagem cremelo pura para registro."
      : null;

  const code = `${assoc.id.toUpperCase()} • Pelagem ${coat.label} (${coat.group}) | Cabeça: ${params.headMark} | Membros: ${params.legMark}`;
  return { code, warning };
}

// ============================================================================
// 4. AVES (GALINHAS & PATOS) — INCUBAÇÃO ARTIFICIAL & POSTURA (%)
// ============================================================================

export interface IncubationProfile {
  id: string;
  label: string;
  totalDays: number;
  stopTurningDay: number;
  candlingDay: number;
  tempIncubation: string;
  tempHatching: string;
  humidityIncubation: string;
  humidityHatching: string;
  notes: string;
}

export const POULTRY_INCUBATION_PROFILES: IncubationProfile[] = [
  {
    id: "galinha",
    label: "Galinha (21 dias)",
    totalDays: 21,
    stopTurningDay: 18,
    candlingDay: 7,
    tempIncubation: "37,5°C a 37,7°C",
    tempHatching: "37,0°C a 37,2°C",
    humidityIncubation: "45% a 55%",
    humidityHatching: "65% a 75%",
    notes: "Virar mínimo 4x/dia até o 18º dia; transferir ao nascedouro nos últimos 3 dias.",
  },
  {
    id: "pato_comum",
    label: "Pato Comum / Pequim (28 dias)",
    totalDays: 28,
    stopTurningDay: 25,
    candlingDay: 8,
    tempIncubation: "37,5°C a 37,7°C",
    tempHatching: "37,0°C a 37,2°C",
    humidityIncubation: "50% a 55%",
    humidityHatching: "65% a 75%",
    notes: "Virar mínimo 4x/dia até o 25º dia; opcional borrifar água morna a partir do 14º dia.",
  },
  {
    id: "pato_mudo",
    label: "Pato Mudo / Cairina (35 dias)",
    totalDays: 35,
    stopTurningDay: 32,
    candlingDay: 10,
    tempIncubation: "37,5°C a 37,7°C",
    tempHatching: "37,0°C a 37,2°C",
    humidityIncubation: "50% a 55%",
    humidityHatching: "70% a 80%",
    notes: "Ciclo longo de 34–35 dias; elevar umidade para 70–80% nos 3 dias finais.",
  },
  {
    id: "codorna",
    label: "Codorna (17 dias)",
    totalDays: 17,
    stopTurningDay: 14,
    candlingDay: 6,
    tempIncubation: "37,6°C a 37,8°C",
    tempHatching: "37,2°C",
    humidityIncubation: "50% a 55%",
    humidityHatching: "65% a 70%",
    notes: "Parar viragem no 14º dia e manter tela fina no nascedouro.",
  },
];

export function calculateIncubationSchedule(profileId: string, startDate: Date) {
  const profile =
    POULTRY_INCUBATION_PROFILES.find((p) => p.id === profileId) ||
    POULTRY_INCUBATION_PROFILES[0];
  return {
    profile,
    startDateIso: addDaysIso(startDate, 0),
    candlingDateIso: addDaysIso(startDate, profile.candlingDay),
    stopTurningDateIso: addDaysIso(startDate, profile.stopTurningDay),
    hatchDateIso: addDaysIso(startDate, profile.totalDays),
  };
}

export function calculateLayingRate(eggsCollected: number, hensCount: number) {
  if (hensCount <= 0) return { ratePercent: 0, status: "Sem aves" };
  const ratePercent = Number(((Math.max(0, eggsCollected) / hensCount) * 100).toFixed(1));
  const status =
    ratePercent >= 80
      ? "Excelente (Pico de postura)"
      : ratePercent >= 60
        ? "Bom (Padrão caipira/semi-intensivo)"
        : "Atenção (Revisar nutrição/luz/estresse)";
  return { ratePercent, status };
}

// ============================================================================
// 5. OVINOS & CAPRINOS — MÉTODO FAMACHA (GRAUS 1 A 5)
// ============================================================================

export const FAMACHA_GRADES = [
  {
    grade: 1,
    label: "Grau 1 — Vermelho-vivo",
    swatch: "#B91C1C",
    condition: "Sem anemia (Saudável)",
    action: "Não vermifugar",
    severity: "ok",
  },
  {
    grade: 2,
    label: "Grau 2 — Vermelho-pálido / Róseo",
    swatch: "#DC2626",
    condition: "Não anêmico (Boa condição)",
    action: "Não vermifugar",
    severity: "ok",
  },
  {
    grade: 3,
    label: "Grau 3 — Rosa / Intermediário",
    swatch: "#F87171",
    condition: "Anemia limítrofe / leve",
    action: "Avaliar ECC/peso e reavaliar em 7–14 dias (tratar se cair)",
    severity: "warning",
  },
  {
    grade: 4,
    label: "Grau 4 — Rosa-pálido",
    swatch: "#FCA5A5",
    condition: "Anemia grave",
    action: "Tratamento obrigatório (vermifugação imediata)",
    severity: "danger",
  },
  {
    grade: 5,
    label: "Grau 5 — Branco",
    swatch: "#FEE2E2",
    condition: "Anemia severa (Risco de morte)",
    action: "URGÊNCIA: vermifugar imediatamente + suporte veterinário",
    severity: "danger",
  },
];

// ============================================================================
// 6. SUÍNOS (ABCS) • APICULTURA (COLMEIAS) • CUNICULTURA (COELHOS)
// ============================================================================

export function calculateSwineMetrics(params: {
  feedKg: number;
  weightGainKg: number;
  littersPerYear: number;
  weanedPerLitter: number;
}) {
  const ca =
    params.weightGainKg > 0
      ? Number((Math.max(0, params.feedKg) / params.weightGainKg).toFixed(2))
      : 0;
  const pfa = Number(Math.max(0, params.littersPerYear).toFixed(2));
  const dfa = Number((pfa * Math.max(0, params.weanedPerLitter)).toFixed(1));
  const caStatus =
    ca === 0
      ? "Informe ração e ganho"
      : ca <= 2.6
        ? "Excelente (Meta ABCS <= 2,6)"
        : ca <= 2.9
          ? "Moderada"
          : "Alta (Revisar desperdício/dieta)";
  const dfaStatus = dfa >= 28 ? "Alta eficiência (>= 28 DFA)" : dfa >= 22 ? "Comercial" : "Abaixo da meta";
  return { ca, pfa, dfa, caStatus, dfaStatus };
}

export function calculateApiaryMetrics(params: {
  honeyKgYear: number;
  activeHives: number;
  totalHives: number;
}) {
  const kgPerHive =
    params.activeHives > 0
      ? Number((Math.max(0, params.honeyKgYear) / params.activeHives).toFixed(1))
      : 0;
  const occupationPct =
    params.totalHives > 0
      ? Number(((Math.min(params.activeHives, params.totalHives) / params.totalHives) * 100).toFixed(1))
      : 0;
  const level =
    kgPerHive >= 30
      ? "Manejo Tecnológico Avançado (>= 30 kg/colmeia)"
      : kgPerHive >= 18
        ? "Produtividade Intermediária (18–30 kg/colmeia)"
        : "Extrativista / Baixa Florada (< 18 kg/colmeia)";
  return { kgPerHive, occupationPct, level };
}

export function calculateRabbitCycle(matingDate: Date, ambientTempC = 24) {
  return {
    matingDateIso: addDaysIso(matingDate, 0),
    palpationDateIso: addDaysIso(matingDate, 14),
    nestBoxDateIso: addDaysIso(matingDate, 28),
    birthDateIso: addDaysIso(matingDate, 31),
    weaningDateIso: addDaysIso(matingDate, 63), // 31d gestação + 32d lactação
    slaughterOrSaleIso: addDaysIso(matingDate, 106), // ~75d de vida
    heatStressAlert: ambientTempC > 28,
  };
}
