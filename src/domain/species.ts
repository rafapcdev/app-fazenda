export type SpeciesId =
  | "bovino"
  | "canino"
  | "ave"
  | "pato"
  | "felino"
  | "suino"
  | "equino"
  | "ovino"
  | "caprino"
  | "bubalino"
  | "coelho"
  | "abelha"
  | "outro";

export type CriadouroTipoId =
  | "fazenda"
  | "bubalinocultura"
  | "canil"
  | "aviario"
  | "apiario"
  | "cunicultura"
  | "haras"
  | "suinocultura"
  | "capril_ovino"
  | "gatil"
  | "misto";

export type AnimalSex = "F" | "M";

export interface SpeciesInfo {
  id: SpeciesId;
  label: string;
  gestationDays: number;
  heatCycleDays: number;
  sireLabel: string;
  breeds: string[];
}

export interface FarmPhaseLabels {
  cria: string;
  recria: string;
  engorda: string;
}

export interface CriadouroTipoInfo {
  id: CriadouroTipoId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: string;
  accentBg: string;
  accentColor: string;
  defaultSpecies: SpeciesId;
  allowedSpecies: SpeciesId[];
  allowedProductionTypes: string[];
  idTagPlaceholder: string;
  locationPlaceholder: string;
  defaultLocation: string;
  animalNoun: string;
  defaultOrderUnit: string;
  phaseLabels: FarmPhaseLabels;
  exampleName: string;
}

export const SPECIES_CATALOG: Record<SpeciesId, SpeciesInfo> = {
  bovino: {
    id: "bovino",
    label: "Bovino (Bois e Vacas)",
    gestationDays: 285,
    heatCycleDays: 21,
    sireLabel: "Touro",
    breeds: [
      "Nelore",
      "Angus",
      "Girolando",
      "Holandesa",
      "Brahman",
      "Senepol",
      "Gir Leiteiro",
      "Jersey",
      "Hereford",
      "Tabapuã",
    ],
  },
  canino: {
    id: "canino",
    label: "Canino (Cachorros)",
    gestationDays: 63,
    heatCycleDays: 180,
    sireLabel: "Padreador",
    breeds: [
      "American Bully",
      "Bulldog Francês",
      "Bulldog Inglês",
      "Pitbull (APBT)",
      "Border Collie",
      "Pastor Alemão",
      "Golden Retriever",
      "Labrador",
      "Rottweiler",
      "Spitz Alemão",
      "Shih-Tzu",
      "Cane Corso",
      "Dobermann",
      "Husky Siberiano",
      "Yorkshire Terrier",
      "Poodle",
      "Pug",
      "Dachshund",
    ],
  },
  ave: {
    id: "ave",
    label: "Aves (Galinhas)",
    gestationDays: 21,
    heatCycleDays: 1,
    sireLabel: "Galo",
    breeds: [
      "Índio Gigante",
      "Rhode Island Red",
      "Embrapa 051",
      "Caipira Pesadão",
      "Brahma",
      "Isa Brown",
      "Garnizé",
      "Plymouth Rock",
      "Sedosa do Japão",
    ],
  },
  pato: {
    id: "pato",
    label: "Patos / Marrecos",
    gestationDays: 28,
    heatCycleDays: 1,
    sireLabel: "Pato Macho",
    breeds: [
      "Pequim",
      "Pato Mudo (Cairina)",
      "Rouen",
      "Corredor Indiano",
      "Khaki Campbell",
      "Marreco",
    ],
  },
  felino: {
    id: "felino",
    label: "Felino (Gatos)",
    gestationDays: 65,
    heatCycleDays: 21,
    sireLabel: "Padreador",
    breeds: [
      "Maine Coon",
      "Persa",
      "Ragdoll",
      "Siamês",
      "Bengal",
      "British Shorthair",
      "Sphynx",
      "Exótico",
      "Sagrado da Birmânia",
      "Azul Russo",
      "Scottish Fold",
    ],
  },
  suino: {
    id: "suino",
    label: "Suíno (Porcos)",
    gestationDays: 114,
    heatCycleDays: 21,
    sireLabel: "Cachaço",
    breeds: ["Landrace", "Large White", "Duroc", "Pietrain", "Moura", "Piau"],
  },
  equino: {
    id: "equino",
    label: "Equino (Cavalos)",
    gestationDays: 340,
    heatCycleDays: 21,
    sireLabel: "Garanhão",
    breeds: [
      "Mangalarga Marchador",
      "Quarto de Milha",
      "Crioulo",
      "Campolina",
      "Árabe",
      "Puro Sangue Inglês",
      "Paint Horse",
      "Appaloosa",
      "Lusitano",
    ],
  },
  ovino: {
    id: "ovino",
    label: "Ovino (Ovelhas)",
    gestationDays: 150,
    heatCycleDays: 17,
    sireLabel: "Carneiro",
    breeds: ["Dorper", "Santa Inês", "White Dorper", "Suffolk", "Texel", "Lacaune"],
  },
  caprino: {
    id: "caprino",
    label: "Caprino (Cabras)",
    gestationDays: 150,
    heatCycleDays: 21,
    sireLabel: "Bode",
    breeds: ["Boer", "Saanen", "Anglo-Nubiana", "Toggenburg", "Parda Alpina"],
  },
  bubalino: {
    id: "bubalino",
    label: "Bubalino (Búfalos)",
    gestationDays: 310,
    heatCycleDays: 21,
    sireLabel: "Touro Búfalo",
    breeds: ["Murrah", "Jafarabadi", "Mediterrâneo", "Carabao", "Nili-Ravi"],
  },
  coelho: {
    id: "coelho",
    label: "Cunicultura (Coelhos)",
    gestationDays: 31,
    heatCycleDays: 14,
    sireLabel: "Reprodutor",
    breeds: ["Nova Zelândia", "Califórnia", "Mini Lop", "Lionhead", "Gigante de Flandres", "Fuzzy Lop"],
  },
  abelha: {
    id: "abelha",
    label: "Apicultura (Colmeias)",
    gestationDays: 21,
    heatCycleDays: 21,
    sireLabel: "Rainha / Enxame",
    breeds: [
      "Apis mellifera (Africanizada)",
      "Jataí (Sem Ferrão)",
      "Uruçu-Nordestina",
      "Mandaçaia",
      "Iraí",
      "Bugia",
    ],
  },
  outro: {
    id: "outro",
    label: "Outra espécie",
    gestationDays: 150,
    heatCycleDays: 21,
    sireLabel: "Reprodutor",
    breeds: [],
  },
};

const ALL_SPECIES_IDS: SpeciesId[] = [
  "bovino",
  "canino",
  "ave",
  "pato",
  "felino",
  "suino",
  "equino",
  "ovino",
  "caprino",
  "bubalino",
  "coelho",
  "abelha",
  "outro",
];

const DEFAULT_PHASE_LABELS: FarmPhaseLabels = {
  cria: "Cria",
  recria: "Recria",
  engorda: "Engorda",
};

export const CRIADOURO_TIPOS: CriadouroTipoInfo[] = [
  {
    id: "canil",
    label: "Canil (Cachorros)",
    shortLabel: "Canil",
    subtitle: "Cães de raça e ninhadas",
    icon: "paw-outline",
    accentBg: "#FEF3DC",
    accentColor: "#B45309",
    defaultSpecies: "canino",
    allowedSpecies: ["canino"],
    allowedProductionTypes: ["ninhadas", "outro"],
    idTagPlaceholder: "Microchip / Pedigree CBKC (opcional)",
    locationPlaceholder: "Baia / Canil / Ala",
    defaultLocation: "Canil Principal",
    animalNoun: "Cão",
    defaultOrderUnit: "filhote",
    phaseLabels: { cria: "Filhote", recria: "Jovem", engorda: "Adulto / Matriz" },
    exampleName: "Ex: Canil Vale Verde",
  },
  {
    id: "aviario",
    label: "Aviário (Galinhas e Patos)",
    shortLabel: "Aviário",
    subtitle: "Galinhas, patos e ovos",
    icon: "egg-outline",
    accentBg: "#E0F2FE",
    accentColor: "#0369A1",
    defaultSpecies: "ave",
    allowedSpecies: ["ave", "pato"],
    allowedProductionTypes: ["ovos", "ninhadas", "outro"],
    idTagPlaceholder: "Anilha / Código da Ave (opcional)",
    locationPlaceholder: "Galpão / Aviário / Piquete",
    defaultLocation: "Galpão 01",
    animalNoun: "Ave",
    defaultOrderUnit: "dúzia",
    phaseLabels: { cria: "Pintinho", recria: "Franga / Recria", engorda: "Postura / Abate" },
    exampleName: "Ex: Aviário Sol Nascente",
  },
  {
    id: "apiario",
    label: "Apiário (Colmeias e Mel)",
    shortLabel: "Apiário",
    subtitle: "Colmeias, enxames e mel",
    icon: "sunny-outline",
    accentBg: "#FEF9C3",
    accentColor: "#A16207",
    defaultSpecies: "abelha",
    allowedSpecies: ["abelha"],
    allowedProductionTypes: ["mel", "outro"],
    idTagPlaceholder: "Nº da Caixa / Colmeia (opcional)",
    locationPlaceholder: "Apiário / Florada / Setor",
    defaultLocation: "Apiário 01",
    animalNoun: "Colmeia",
    defaultOrderUnit: "kg",
    phaseLabels: { cria: "Enxame Novo", recria: "Em Formação", engorda: "Colmeia Produtiva" },
    exampleName: "Ex: Apiário Flor do Campo",
  },
  {
    id: "cunicultura",
    label: "Cunicultura (Coelhos)",
    shortLabel: "Coelhos",
    subtitle: "Coelhos e ninhadas",
    icon: "sparkles-outline",
    accentBg: "#F1F5F9",
    accentColor: "#475569",
    defaultSpecies: "coelho",
    allowedSpecies: ["coelho"],
    allowedProductionTypes: ["ninhadas", "outro"],
    idTagPlaceholder: "Tatuagem / Brinco / Gaiola (opcional)",
    locationPlaceholder: "Gaiola / Ala / Lote",
    defaultLocation: "Gaiola 01",
    animalNoun: "Coelho",
    defaultOrderUnit: "filhote",
    phaseLabels: { cria: "Láparo / Filhote", recria: "Recria", engorda: "Adulto / Reprodutor" },
    exampleName: "Ex: Criadouro Vale dos Coelhos",
  },
  {
    id: "fazenda",
    label: "Fazenda / Pecuária",
    shortLabel: "Fazenda",
    subtitle: "Bois e vacas (corte/leite)",
    icon: "leaf-outline",
    accentBg: "#E7F4EC",
    accentColor: "#1F5E3B",
    defaultSpecies: "bovino",
    allowedSpecies: ["bovino"],
    allowedProductionTypes: ["leite", "queijo", "ninhadas", "outro"],
    idTagPlaceholder: "Brinco / Manejo (opcional)",
    locationPlaceholder: "Pasto / Piquete / Lote atual",
    defaultLocation: "Pasto Geral",
    animalNoun: "Bovino",
    defaultOrderUnit: "L",
    phaseLabels: DEFAULT_PHASE_LABELS,
    exampleName: "Ex: Fazenda Boa Vista",
  },
  {
    id: "bubalinocultura",
    label: "Bubalinocultura (Búfalos)",
    shortLabel: "Búfalos",
    subtitle: "Búfalos de leite e corte",
    icon: "shield-outline",
    accentBg: "#E0E7FF",
    accentColor: "#3730A3",
    defaultSpecies: "bubalino",
    allowedSpecies: ["bubalino"],
    allowedProductionTypes: ["leite", "queijo", "ninhadas", "outro"],
    idTagPlaceholder: "Brinco / Manejo (opcional)",
    locationPlaceholder: "Pasto / Piquete / Lote atual",
    defaultLocation: "Pasto Geral",
    animalNoun: "Búfalo",
    defaultOrderUnit: "L",
    phaseLabels: DEFAULT_PHASE_LABELS,
    exampleName: "Ex: Fazenda Marajó Búfalos",
  },
  {
    id: "haras",
    label: "Haras / Equinos (Cavalos)",
    shortLabel: "Equinos / Haras",
    subtitle: "Cavalos, éguas e potros",
    icon: "ribbon-outline",
    accentBg: "#F3E8FF",
    accentColor: "#7E22CE",
    defaultSpecies: "equino",
    allowedSpecies: ["equino"],
    allowedProductionTypes: ["ninhadas", "outro"],
    idTagPlaceholder: "Microchip / Registro ABCCMM/ABQM (opcional)",
    locationPlaceholder: "Baia / Piquete / Haras",
    defaultLocation: "Baia 01",
    animalNoun: "Cavalo",
    defaultOrderUnit: "unid.",
    phaseLabels: { cria: "Potro", recria: "Potro Recria", engorda: "Adulto / Montaria" },
    exampleName: "Ex: Haras Santa Helena",
  },
  {
    id: "suinocultura",
    label: "Granja de Suínos",
    shortLabel: "Suínos",
    subtitle: "Porcos e matrizes",
    icon: "nutrition-outline",
    accentBg: "#FCE7F3",
    accentColor: "#BE185D",
    defaultSpecies: "suino",
    allowedSpecies: ["suino"],
    allowedProductionTypes: ["ninhadas", "outro"],
    idTagPlaceholder: "Brinco / Mossa / Tatuagem (opcional)",
    locationPlaceholder: "Baia / Creche / Galpão",
    defaultLocation: "Baia 01",
    animalNoun: "Suíno",
    defaultOrderUnit: "unid.",
    phaseLabels: { cria: "Leitão", recria: "Creche / Recria", engorda: "Terminação / Matriz" },
    exampleName: "Ex: Granja Ouro Branco",
  },
  {
    id: "capril_ovino",
    label: "Capril / Ovinos",
    shortLabel: "Ovinos/Cap.",
    subtitle: "Ovelhas e cabras",
    icon: "trail-sign-outline",
    accentBg: "#ECFDF5",
    accentColor: "#047857",
    defaultSpecies: "ovino",
    allowedSpecies: ["ovino", "caprino"],
    allowedProductionTypes: ["leite", "queijo", "ninhadas", "outro"],
    idTagPlaceholder: "Brinco / Tatuagem (opcional)",
    locationPlaceholder: "Piquete / Aprisco / Lote",
    defaultLocation: "Aprisco 01",
    animalNoun: "Ovino/Caprino",
    defaultOrderUnit: "unid.",
    phaseLabels: DEFAULT_PHASE_LABELS,
    exampleName: "Ex: Capril Serra Azul",
  },
  {
    id: "gatil",
    label: "Gatil (Gatos)",
    shortLabel: "Gatil",
    subtitle: "Felinos de raça",
    icon: "heart-outline",
    accentBg: "#FDECEC",
    accentColor: "#C93535",
    defaultSpecies: "felino",
    allowedSpecies: ["felino"],
    allowedProductionTypes: ["ninhadas", "outro"],
    idTagPlaceholder: "Microchip / Pedigree FIFe/WCF (opcional)",
    locationPlaceholder: "Gatil / Ala / Ambiente",
    defaultLocation: "Gatil Principal",
    animalNoun: "Gato",
    defaultOrderUnit: "filhote",
    phaseLabels: { cria: "Filhote", recria: "Jovem", engorda: "Adulto / Matriz" },
    exampleName: "Ex: Gatil Real",
  },
  {
    id: "misto",
    label: "Criadouro Misto",
    shortLabel: "Misto",
    subtitle: "Várias espécies juntas",
    icon: "grid-outline",
    accentBg: "#EEF2EC",
    accentColor: "#374151",
    defaultSpecies: "bovino",
    allowedSpecies: ALL_SPECIES_IDS,
    allowedProductionTypes: ["ovos", "leite", "mel", "ninhadas", "queijo", "outro"],
    idTagPlaceholder: "Brinco / Microchip / Anilha (opcional)",
    locationPlaceholder: "Pasto / Baia / Galpão / Lote",
    defaultLocation: "Setor Geral",
    animalNoun: "Animal",
    defaultOrderUnit: "unid.",
    phaseLabels: DEFAULT_PHASE_LABELS,
    exampleName: "Ex: Sítio Recanto Feliz",
  },
];

export const SPECIES_LIST: SpeciesInfo[] = Object.values(SPECIES_CATALOG);

export function getSpeciesInfo(speciesId?: string | null): SpeciesInfo {
  if (speciesId && speciesId in SPECIES_CATALOG) {
    return SPECIES_CATALOG[speciesId as SpeciesId];
  }
  return SPECIES_CATALOG.bovino;
}

export function getCriadouroTipoInfo(tipoId?: string | null): CriadouroTipoInfo {
  return (
    CRIADOURO_TIPOS.find((t) => t.id === tipoId) ||
    CRIADOURO_TIPOS.find((t) => t.id === "fazenda")!
  );
}

/**
 * Infere o tipo de criadouro a partir do objeto `farm` (compatível com criações antigas
 * que eventualmente só possuam `especiePadrao`).
 */
export function resolveFarmCriadouroInfo(
  farm?: { tipoCriadouro?: string | null; especiePadrao?: string | null } | null
): CriadouroTipoInfo {
  if (farm?.tipoCriadouro) {
    const exact = CRIADOURO_TIPOS.find((t) => t.id === farm.tipoCriadouro);
    if (exact) return exact;
  }
  if (farm?.especiePadrao) {
    const bySpecies = CRIADOURO_TIPOS.find(
      (t) => t.id !== "misto" && t.allowedSpecies.includes(farm.especiePadrao as SpeciesId)
    );
    if (bySpecies) return bySpecies;
  }
  return getCriadouroTipoInfo("fazenda");
}

/**
 * Retorna a lista de espécies permitidas para o criadouro informado.
 * Se `currentSpeciesId` for passado (ex.: edição de animal legado), garante que ele
 * continue selecionável para não quebrar cadastros existentes.
 */
export function getAllowedSpeciesForFarm(
  farm?: { tipoCriadouro?: string | null; especiePadrao?: string | null } | null,
  currentSpeciesId?: string | null
): SpeciesInfo[] {
  const info = resolveFarmCriadouroInfo(farm);
  const ids = [...info.allowedSpecies];
  if (
    currentSpeciesId &&
    currentSpeciesId in SPECIES_CATALOG &&
    !ids.includes(currentSpeciesId as SpeciesId)
  ) {
    ids.push(currentSpeciesId as SpeciesId);
  }
  return ids.map((id) => SPECIES_CATALOG[id]);
}

/**
 * SISBOV é um registro oficial exclusivamente de bovinos e bubalinos no Brasil.
 */
export function isSisbovSpecies(speciesId?: string | null): boolean {
  return speciesId === "bovino" || speciesId === "bubalino";
}

export function getFarmPhaseOptions(
  farm?: { tipoCriadouro?: string | null; especiePadrao?: string | null } | null
): Array<{ id: "cria" | "recria" | "engorda"; label: string }> {
  const info = resolveFarmCriadouroInfo(farm);
  return [
    { id: "cria", label: info.phaseLabels.cria },
    { id: "recria", label: info.phaseLabels.recria },
    { id: "engorda", label: info.phaseLabels.engorda },
  ];
}

export function getGestationDays(
  speciesId?: string | null,
  customGestationDays?: number | null
): number {
  if (
    typeof customGestationDays === "number" &&
    Number.isFinite(customGestationDays) &&
    customGestationDays > 0
  ) {
    return Math.round(customGestationDays);
  }
  return getSpeciesInfo(speciesId).gestationDays;
}
