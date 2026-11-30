export type EmsFederationId = "fife" | "fife-br" | "wcf" | "tica";

export interface EmsFederation {
  id: EmsFederationId;
  shortName: string;
  name: string;
  region: string;
  description: string;
  usesEyeCodeScale: boolean;
}

export interface EmsBreed {
  code: string;
  name: string;
  popular?: boolean;
  defaultEyeRequired?: boolean;
  federations: EmsFederationId[];
}

export interface EmsCoatOption {
  code: string;
  label: string;
  category: "solido" | "bicolor" | "tabby" | "silver_golden" | "point" | "tortie";
  searchTerms: string;
}

export interface EmsEyeOption {
  code: string;
  label: string;
  description: string;
}

export const EMS_FEDERATIONS: EmsFederation[] = [
  {
    id: "fife",
    shortName: "FIFe",
    name: "Fédération Internationale Féline (FIFe)",
    region: "Europa e mundo",
    description:
      "Norma internacional FIFe: raça de 3 letras, pelagem e sufixo numérico dos olhos (61–67).",
    usesEyeCodeScale: true,
  },
  {
    id: "fife-br",
    shortName: "FIFE-br",
    name: "Federação Felina Brasileira (FIFE-br)",
    region: "Brasil",
    description:
      "Catálogo oficial aplicado em exposições e registros felinos da FIFE-br no Brasil.",
    usesEyeCodeScale: true,
  },
  {
    id: "wcf",
    shortName: "WCF",
    name: "World Cat Federation (WCF)",
    region: "Mundial",
    description:
      "Catálogo WCF para raças reconhecidas, variações de pelagem e códigos de olhos da federação mundial.",
    usesEyeCodeScale: true,
  },
  {
    id: "tica",
    shortName: "TICA",
    name: "The International Cat Association (TICA)",
    region: "Américas e mundo",
    description:
      "Combinações de raça e pelagem alinhadas ao padrão TICA com equivalência EMS para fichas do gatil.",
    usesEyeCodeScale: false,
  },
];

const ALL_FEDS: EmsFederationId[] = ["fife", "fife-br", "wcf", "tica"];

export const EMS_BREEDS: EmsBreed[] = [
  { code: "ABY", name: "Abyssinian", popular: true, federations: ALL_FEDS },
  { code: "ACL", name: "American Curl Longhair", federations: ALL_FEDS },
  { code: "ACS", name: "American Curl Shorthair", federations: ALL_FEDS },
  { code: "BAL", name: "Balinese", federations: ALL_FEDS },
  { code: "BEN", name: "Bengal", popular: true, federations: ALL_FEDS },
  { code: "BLH", name: "British Longhair", federations: ALL_FEDS },
  { code: "BSH", name: "British Shorthair", popular: true, defaultEyeRequired: true, federations: ALL_FEDS },
  { code: "BUR", name: "Burmese", federations: ALL_FEDS },
  { code: "BML", name: "Burmilla", federations: ALL_FEDS },
  { code: "CHA", name: "Chartreux", federations: ALL_FEDS },
  { code: "CRX", name: "Cornish Rex", federations: ALL_FEDS },
  { code: "CYM", name: "Cymric", federations: ALL_FEDS },
  { code: "DRX", name: "Devon Rex", federations: ALL_FEDS },
  { code: "DSP", name: "Don Sphynx", federations: ["fife", "fife-br", "wcf"] },
  { code: "MAU", name: "Egyptian Mau", federations: ALL_FEDS },
  { code: "EUR", name: "European", federations: ["fife", "fife-br", "wcf"] },
  { code: "EXO", name: "Exotic", defaultEyeRequired: true, federations: ALL_FEDS },
  { code: "GRX", name: "German Rex", federations: ["fife", "fife-br", "wcf"] },
  { code: "JBS", name: "Japanese Bobtail Shorthair", federations: ALL_FEDS },
  { code: "KOR", name: "Korat", federations: ALL_FEDS },
  { code: "KBL", name: "Kurilean Bobtail Longhair", federations: ALL_FEDS },
  { code: "KBS", name: "Kurilean Bobtail Shorthair", federations: ALL_FEDS },
  { code: "LPL", name: "LaPerm Longhair", federations: ALL_FEDS },
  { code: "LPS", name: "LaPerm Shorthair", federations: ALL_FEDS },
  { code: "MCO", name: "Maine Coon", popular: true, federations: ALL_FEDS },
  { code: "MAN", name: "Manx", federations: ALL_FEDS },
  { code: "NEM", name: "Neva Masquerade", federations: ALL_FEDS },
  { code: "NFO", name: "Norwegian Forest Cat", federations: ALL_FEDS },
  { code: "OCI", name: "Ocicat", federations: ALL_FEDS },
  { code: "OLH", name: "Oriental Longhair", federations: ALL_FEDS },
  { code: "OSH", name: "Oriental Shorthair", federations: ALL_FEDS },
  { code: "PER", name: "Persian", popular: true, defaultEyeRequired: true, federations: ALL_FEDS },
  { code: "PEB", name: "Peterbald", federations: ALL_FEDS },
  { code: "RAG", name: "Ragdoll", popular: true, federations: ALL_FEDS },
  { code: "RUS", name: "Russian Blue", federations: ALL_FEDS },
  { code: "SBI", name: "Sacred Birman", federations: ALL_FEDS },
  { code: "SRL", name: "Selkirk Rex Longhair", federations: ALL_FEDS },
  { code: "SRS", name: "Selkirk Rex Shorthair", federations: ALL_FEDS },
  { code: "SIA", name: "Siamese", federations: ALL_FEDS },
  { code: "SIB", name: "Siberian", popular: true, federations: ALL_FEDS },
  { code: "SIN", name: "Singapura", federations: ALL_FEDS },
  { code: "SNO", name: "Snowshoe", federations: ALL_FEDS },
  { code: "SOK", name: "Sokoke", federations: ["fife", "fife-br", "wcf"] },
  { code: "SOM", name: "Somali", federations: ALL_FEDS },
  { code: "SPH", name: "Sphynx", popular: true, federations: ALL_FEDS },
  { code: "THA", name: "Thai", federations: ALL_FEDS },
  { code: "TUA", name: "Turkish Angora", federations: ALL_FEDS },
  { code: "TUV", name: "Turkish Van", federations: ALL_FEDS },
];

export const EMS_COATS: EmsCoatOption[] = [
  // Sólidos
  { code: "n", label: "Preto sólido (Black / Seal)", category: "solido", searchTerms: "preto black seal solido n" },
  { code: "a", label: "Azul sólido (Blue)", category: "solido", searchTerms: "azul blue cinza solido a" },
  { code: "b", label: "Chocolate sólido", category: "solido", searchTerms: "chocolate marrom b" },
  { code: "c", label: "Lilás sólido (Lilac)", category: "solido", searchTerms: "lilas lilac lavanda c" },
  { code: "d", label: "Vermelho (Red)", category: "solido", searchTerms: "vermelho red ruivo laranja d" },
  { code: "e", label: "Creme (Cream)", category: "solido", searchTerms: "creme cream bege e" },
  { code: "o", label: "Canela (Cinnamon / Sorrel)", category: "solido", searchTerms: "canela cinnamon sorrel o" },
  { code: "p", label: "Fawn (Fulvo)", category: "solido", searchTerms: "fawn fulvo p" },
  { code: "w", label: "Branco sólido (White)", category: "solido", searchTerms: "branco white w" },
  // Tortie
  { code: "f", label: "Tortie preto (Black Tortie)", category: "tortie", searchTerms: "tortie escama tartaruga preto f" },
  { code: "g", label: "Tortie azul (Blue Tortie)", category: "tortie", searchTerms: "tortie azul blue cream g" },
  { code: "h", label: "Tortie chocolate", category: "tortie", searchTerms: "tortie chocolate h" },
  { code: "j", label: "Tortie lilás", category: "tortie", searchTerms: "tortie lilas j" },
  // Bicolor / Com branco
  { code: "n 03", label: "Preto Bicolor", category: "bicolor", searchTerms: "preto bicolor branco n 03" },
  { code: "a 03", label: "Azul Bicolor", category: "bicolor", searchTerms: "azul bicolor branco a 03" },
  { code: "d 03", label: "Vermelho Bicolor", category: "bicolor", searchTerms: "vermelho bicolor d 03" },
  { code: "f 03", label: "Tortie Preto Bicolor (Calico)", category: "bicolor", searchTerms: "calico tricolore tortie bicolor f 03" },
  { code: "n 02", label: "Preto Arlequim (Harlequin)", category: "bicolor", searchTerms: "arlequim harlequin n 02" },
  { code: "n 01", label: "Preto Van", category: "bicolor", searchTerms: "van preto n 01" },
  { code: "n 09", label: "Preto com branco (indeterminado)", category: "bicolor", searchTerms: "com branco n 09" },
  // Tabby
  { code: "n 22", label: "Preto Tabby Clássico (Blotched)", category: "tabby", searchTerms: "tabby classico blotched tigrado n 22" },
  { code: "n 23", label: "Preto Tabby Mackerel (Tigrado)", category: "tabby", searchTerms: "tabby mackerel tigrado n 23" },
  { code: "n 24", label: "Preto Tabby Spotted (Pintado)", category: "tabby", searchTerms: "tabby spotted pintado bengal n 24" },
  { code: "n 25", label: "Preto Tabby Ticked", category: "tabby", searchTerms: "tabby ticked abyssinian n 25" },
  { code: "a 22", label: "Azul Tabby Clássico", category: "tabby", searchTerms: "azul tabby classico a 22" },
  { code: "a 24", label: "Azul Tabby Spotted", category: "tabby", searchTerms: "azul tabby spotted a 24" },
  { code: "d 22", label: "Vermelho Tabby Clássico", category: "tabby", searchTerms: "vermelho tabby classico ruivo d 22" },
  { code: "n 22 03", label: "Preto Tabby Clássico Bicolor", category: "tabby", searchTerms: "tabby bicolor maine coon n 22 03" },
  // Silver & Golden
  { code: "ns", label: "Preto Smoke (Fumaça)", category: "silver_golden", searchTerms: "smoke fumaca silver ns" },
  { code: "ns 11", label: "Black Silver Shaded", category: "silver_golden", searchTerms: "silver shaded chinchilla ns 11" },
  { code: "ns 12", label: "Black Silver Shell (Chinchilla)", category: "silver_golden", searchTerms: "silver shell chinchilla ns 12" },
  { code: "ns 22", label: "Black Silver Tabby Clássico", category: "silver_golden", searchTerms: "silver tabby classico ns 22" },
  { code: "ns 24", label: "Black Silver Spotted Tabby", category: "silver_golden", searchTerms: "silver spotted ns 24" },
  { code: "ny 11", label: "Black Golden Shaded", category: "silver_golden", searchTerms: "golden shaded dourado ny 11" },
  { code: "ny 12", label: "Black Golden Shell", category: "silver_golden", searchTerms: "golden shell ny 12" },
  { code: "ny 25", label: "Black Golden Ticked Tabby", category: "silver_golden", searchTerms: "golden ticked ny 25" },
  // Point (Colourpoint / Ragdoll / Siamês / Neva)
  { code: "n 33", label: "Seal Point (Colourpoint)", category: "point", searchTerms: "seal point siames ragdoll colourpoint n 33" },
  { code: "a 33", label: "Blue Point", category: "point", searchTerms: "blue point azul ragdoll a 33" },
  { code: "b 33", label: "Chocolate Point", category: "point", searchTerms: "chocolate point b 33" },
  { code: "c 33", label: "Lilac Point", category: "point", searchTerms: "lilac point lilas c 33" },
  { code: "d 33", label: "Red Point (Flame Point)", category: "point", searchTerms: "red flame point d 33" },
  { code: "n 04 33", label: "Seal Mitted (Ragdoll)", category: "point", searchTerms: "seal mitted ragdoll n 04 33" },
  { code: "a 03 33", label: "Blue Bicolor Point (Ragdoll)", category: "point", searchTerms: "blue bicolor point ragdoll a 03 33" },
  { code: "n 21 33", label: "Seal Lynx / Tabby Point", category: "point", searchTerms: "seal lynx tabby point neva n 21 33" },
  { code: "n 32", label: "Seal Mink (Tonkinese)", category: "point", searchTerms: "mink tonkinese n 32" },
  { code: "n 31", label: "Seal Sepia (Burmese)", category: "point", searchTerms: "sepia burmese n 31" },
];

export const EMS_EYES: EmsEyeOption[] = [
  { code: "", label: "Sem código de olhos (não exigido pela raça/norma)", description: "Omitido quando a cor dos olhos é fixa na raça ou não exigida." },
  { code: "61", label: "61 — Azul (Blue)", description: "Olhos azuis (comum em brancos e bicolores/points)." },
  { code: "62", label: "62 — Laranja / Cobre (Orange / Copper)", description: "Olhos cobre, âmbar ou laranja intenso (ex.: BSH n 62)." },
  { code: "63", label: "63 — Ímpares (Odd-eyed / Heterocromia)", description: "Um olho azul e um olho laranja/cobre ou verde." },
  { code: "64", label: "64 — Verde (Green)", description: "Olhos verdes (ex.: Silver/Golden Shaded, Russian Blue)." },
  { code: "65", label: "65 — Burmese (Amarelo / Dourado)", description: "Tonalidade dourada específica do padrão Burmese." },
  { code: "66", label: "66 — Tonkinese (Água-marinha)", description: "Tonalidade azul-esverdeada água-marinha (Mink)." },
  { code: "67", label: "67 — Siamês (Azul Profundo)", description: "Azul safira intenso típico de gatos Colourpoint/Siamês." },
];

export const EMS_GLOSSARY = [
  {
    term: "EMS",
    definition:
      "Easy Mind System — sistema internacional de codificação felina que combina raça (3 letras), pelagem e, quando aplicável, cor dos olhos.",
  },
  {
    term: "Token de pelagem",
    definition:
      "Letra ou combinação oficial que descreve cor, diluição, prata/dourado e padrão na tabela EMS (ex.: n = preto, a = azul, ny 11 = golden shaded).",
  },
  {
    term: "Sufixo 61–67",
    definition:
      "Códigos numéricos de cor dos olhos na escala FIFe/WCF/FIFE-br (ex.: 61 azul, 62 cobre, 63 ímpares, 64 verde).",
  },
  {
    term: "Catálogo EMS",
    definition:
      "Tabela unificada entre a Calculadora EMS pública e as fichas de reprodutor, matriz e filhote do FarmCare.",
  },
];

export const EMS_COMMON_ERRORS = [
  "Misturar catálogos de federações diferentes (FIFe, WCF, FIFE-br, TICA) sem validar a raça.",
  "Omitir o código de olhos (61–67) em raças/cores onde a norma exige o sufixo (ex.: brancos w 61/62/63 ou sólidos BSH/PER).",
  "Confundir nome comercial da cor (ex.: 'cinza' ou 'dourado') com o token EMS oficial (a ou ny).",
  "Reutilizar o código EMS de outro filhote da ninhada sem atualizar pelagem ou olhos.",
];

export function getFederationInfo(fedId?: string | null): EmsFederation {
  const norm = String(fedId || "fife").toLowerCase();
  return EMS_FEDERATIONS.find((f) => f.id === norm) || EMS_FEDERATIONS[0];
}

export function getBreedsForFederation(fedId: EmsFederationId): EmsBreed[] {
  return EMS_BREEDS.filter((b) => b.federations.includes(fedId));
}

export function filterEmsCoats(query: string): EmsCoatOption[] {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return EMS_COATS;
  return EMS_COATS.filter(
    (c) =>
      c.code.toLowerCase().includes(q) ||
      c.label.toLowerCase().includes(q) ||
      c.searchTerms.includes(q)
  );
}

export interface EmsBuildInput {
  federation: EmsFederationId;
  breedCode: string;
  coatCode?: string;
  eyeCode?: string;
}

export interface EmsDecodedResult {
  code: string;
  federation: EmsFederation;
  breed: EmsBreed | null;
  coat: EmsCoatOption | null;
  eye: EmsEyeOption | null;
  summary: string;
}

/**
 * Monta e decodifica um código EMS completo (ex: "BSH n 62").
 */
export function buildEmsCode(input: EmsBuildInput): EmsDecodedResult {
  const federation = getFederationInfo(input.federation);
  const breedCode = String(input.breedCode || "").trim().toUpperCase();
  const coatCode = String(input.coatCode || "").trim();
  const eyeCode = federation.usesEyeCodeScale ? String(input.eyeCode || "").trim() : "";

  const breed = EMS_BREEDS.find((b) => b.code === breedCode) || null;
  const coat = EMS_COATS.find((c) => c.code === coatCode) || null;
  const eye = EMS_EYES.find((e) => e.code === eyeCode && eyeCode !== "") || null;

  const parts = [breedCode, coatCode, eyeCode].filter(Boolean);
  const code = parts.join(" ");

  const summaryParts: string[] = [];
  if (breed) summaryParts.push(`${breed.name} (${breed.code})`);
  if (coat) summaryParts.push(coat.label);
  else if (coatCode) summaryParts.push(`Pelagem ${coatCode}`);
  if (eye) summaryParts.push(`Olhos ${eye.label.replace(/^\d+\s*—\s*/, "")}`);

  return {
    code,
    federation,
    breed,
    coat,
    eye,
    summary: summaryParts.join(" • "),
  };
}
