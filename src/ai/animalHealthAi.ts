import { getSpeciesInfo } from "../domain/species";
import { callGeminiGenerateContent, DEFAULT_GEMINI_MODEL, getGeminiConfig } from "./geminiConfig";

export type DiseaseSeverity = "leve" | "moderada" | "grave";
export type DiseaseStatus = "em_tratamento" | "recuperado" | "cronico";

export interface DiseaseRecord {
  id: string;
  nome: string;
  dataInicio: string;
  gravidade: DiseaseSeverity;
  status: DiseaseStatus;
  sintomas: string;
  veterinario: string;
  obs: string;
}

export interface MedicationRecord {
  id: string;
  remedio: string;
  dataAplicacao: string;
  motivo: string;
  doencaRelacionada: string;
  dose: string;
  via: string;
  carenciaDias: number;
  veterinario: string;
}

export type AnatomicalAreaId =
  | "geral"
  | "olhos_mucosa"
  | "pele_pelagem"
  | "cascos_locomocao"
  | "respiracao_comportamento"
  | "ubere_abdomen";

export interface HealthAiAnalysisRecord {
  id: string;
  data: string;
  mediaType: "image" | "video";
  mediaPreviewUri?: string;
  area: AnatomicalAreaId;
  areaLabel: string;
  sintomasRelatados: string;
  engine: "gemini-multimodal" | "vet-ai-local";
  nivelUrgencia: "baixa" | "moderada" | "alta";
  urgenciaLabel: string;
  resumoClinico: string;
  hipotesesTecnicas: string[];
  cuidadosImediatos: string[];
  alertasHistorico: string[];
  perguntasVeterinario: string[];
  sinaisEmergencia: string[];
}

export interface LifeTimelineEvent {
  id: string;
  data: string;
  tipo: "nascimento" | "doenca" | "remedio" | "analise_ia" | "pesagem" | "reproducao";
  titulo: string;
  detalhe: string;
  badge?: string;
}

export const ANATOMICAL_AREAS: Array<{ id: AnatomicalAreaId; label: string; icon: string }> = [
  { id: "geral", label: "Aparência Geral & Postura", icon: "paw-outline" },
  { id: "olhos_mucosa", label: "Olhos / Mucosa (FAMACHA)", icon: "eye-outline" },
  { id: "pele_pelagem", label: "Pele, Pelagem & Lesões", icon: "bandage-outline" },
  { id: "cascos_locomocao", label: "Patas, Cascos & Locomoção", icon: "walk-outline" },
  { id: "respiracao_comportamento", label: "Respiração & Comportamento", icon: "pulse-outline" },
  { id: "ubere_abdomen", label: "Úbere, Abdômen & Parto", icon: "medkit-outline" },
];

export const DISEASE_SEVERITY_OPTIONS: Array<{ id: DiseaseSeverity; label: string }> = [
  { id: "leve", label: "Leve" },
  { id: "moderada", label: "Moderada" },
  { id: "grave", label: "Grave" },
];

export const DISEASE_STATUS_OPTIONS: Array<{ id: DiseaseStatus; label: string }> = [
  { id: "em_tratamento", label: "Em tratamento" },
  { id: "recuperado", label: "Recuperado" },
  { id: "cronico", label: "Crônico / Acompanhamento" },
];

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ============================================================================
// 1. REGISTROS DO HISTÓRICO DE VIDA (DOENÇAS E REMÉDIOS)
// ============================================================================

export function createDiseaseRecord(input: {
  nome: string;
  dataInicio?: string;
  gravidade?: DiseaseSeverity;
  status?: DiseaseStatus;
  sintomas?: string;
  veterinario?: string;
  obs?: string;
}): DiseaseRecord {
  return {
    id: makeId("doenca"),
    nome: String(input.nome || "").trim(),
    dataInicio: String(input.dataInicio || todayIso()).slice(0, 10),
    gravidade: input.gravidade || "moderada",
    status: input.status || "em_tratamento",
    sintomas: String(input.sintomas || "").trim(),
    veterinario: String(input.veterinario || "").trim(),
    obs: String(input.obs || "").trim(),
  };
}

export function createMedicationRecord(input: {
  remedio: string;
  dataAplicacao?: string;
  motivo: string;
  doencaRelacionada?: string;
  dose?: string;
  via?: string;
  carenciaDias?: number | string;
  veterinario?: string;
}): MedicationRecord {
  const carencia = Math.max(0, parseInt(String(input.carenciaDias ?? "0"), 10) || 0);
  return {
    id: makeId("med"),
    remedio: String(input.remedio || "").trim(),
    dataAplicacao: String(input.dataAplicacao || todayIso()).slice(0, 10),
    motivo: String(input.motivo || "").trim(),
    doencaRelacionada: String(input.doencaRelacionada || "").trim(),
    dose: String(input.dose || "").trim(),
    via: String(input.via || "Oral / Subcutânea").trim(),
    carenciaDias: carencia,
    veterinario: String(input.veterinario || "").trim(),
  };
}

/**
 * Monta a Linha do Tempo cronológica completa de vida do animal.
 */
export function buildAnimalLifeTimeline(animal: Record<string, any>): LifeTimelineEvent[] {
  const events: LifeTimelineEvent[] = [];

  if (animal.dataNacimento) {
    events.push({
      id: "birth",
      data: String(animal.dataNacimento).slice(0, 10),
      tipo: "nascimento",
      titulo: "Nascimento / Entrada no Plantel",
      detalhe: animal.pesoNascimento
        ? `Peso ao nascer: ${animal.pesoNascimento} kg`
        : `Espécie: ${getSpeciesInfo(animal.especie).label}`,
      badge: "Início",
    });
  }

  for (const d of (animal.historicoDoencas || []) as DiseaseRecord[]) {
    events.push({
      id: d.id,
      data: d.dataInicio || "",
      tipo: "doenca",
      titulo: `Doença: ${d.nome}`,
      detalhe: [
        d.sintomas ? `Sintomas: ${d.sintomas}` : "",
        d.veterinario ? `Vet.: ${d.veterinario}` : "",
        d.obs || "",
      ]
        .filter(Boolean)
        .join(" • "),
      badge: d.status === "recuperado" ? "Recuperado" : d.gravidade.toUpperCase(),
    });
  }

  for (const m of (animal.historicoMedicamentos || []) as MedicationRecord[]) {
    events.push({
      id: m.id,
      data: m.dataAplicacao || "",
      tipo: "remedio",
      titulo: `Remédio/Vacina: ${m.remedio}`,
      detalhe: [
        `Por quê: ${m.motivo}`,
        m.doencaRelacionada ? `Relacionado a: ${m.doencaRelacionada}` : "",
        m.dose ? `Dose: ${m.dose} (${m.via})` : "",
        m.carenciaDias > 0 ? `Carência: ${m.carenciaDias}d` : "",
      ]
        .filter(Boolean)
        .join(" • "),
      badge: m.carenciaDias > 0 ? `Carência ${m.carenciaDias}d` : "Aplicado",
    });
  }

  for (const ai of (animal.historicoAnalisesIa || []) as HealthAiAnalysisRecord[]) {
    events.push({
      id: ai.id,
      data: ai.data || "",
      tipo: "analise_ia",
      titulo: `Análise IA (${ai.mediaType === "video" ? "Vídeo" : "Foto"}) • ${ai.areaLabel}`,
      detalhe: ai.resumoClinico,
      badge: `Urgência ${ai.nivelUrgencia}`,
    });
  }

  for (const p of animal.pesagens || []) {
    if (p.data && p.pesoKg) {
      events.push({
        id: p.id || `w_${p.data}`,
        data: String(p.data).slice(0, 10),
        tipo: "pesagem",
        titulo: `Pesagem: ${p.pesoKg} kg`,
        detalhe: "Acompanhamento de desenvolvimento ponderal (GMD)",
      });
    }
  }

  for (const ins of animal.inseminacao || []) {
    if (ins.dataInseminacao) {
      events.push({
        id: ins.id || `ins_${ins.dataInseminacao}`,
        data: String(ins.dataInseminacao).slice(0, 10),
        tipo: "reproducao",
        titulo: `Reprodução: ${ins.tipoInseminacao || "Cobertura"}`,
        detalhe: `Reprodutor: ${ins.reprodutorUsado || ins.touroUsadoInseminacao || "—"} • Resultado: ${ins.resultado || "pendente"}`,
        badge: ins.resultado || "pendente",
      });
    }
  }

  return events.sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
}

// ============================================================================
// 2. IA ESPECIALIZADA EM SAÚDE ANIMAL (FOTO / VÍDEO + PRONTUÁRIO)
// ============================================================================

const SPECIES_CLINICAL_KB: Record<
  string,
  Record<AnatomicalAreaId, { hipoteses: string[]; cuidados: string[] }>
> = {
  canino: {
    geral: {
      hipoteses: ["Apatia por dor, febre ou infecção viral/bacteriana", "Desidratação ou alteração metabólica", "Parasitismo intestinal/hemoparasitose (doença do carrapato)"],
      cuidados: ["Aferir temperatura retal (normal cão: 38,0–39,2°C)", "Verificar hidratação e cor das gengivas", "Isolar de filhotes não vacinados até avaliação clínica"],
    },
    olhos_mucosa: {
      hipoteses: ["Conjuntivite bacteriana/alérgica ou úlcera de córnea", "Mucosa pálida sugerindo anemia (babesiose/erliquiose)", "Secreção ocular associada a viroses respiratórias"],
      cuidados: ["Limpar suavemente com solução fisiológica 0,9%", "Não aplicar colírio com corticoide sem teste de fluoresceína veterinário", "Observar se há fotofobia ou piscar excessivo"],
    },
    pele_pelagem: {
      hipoteses: ["Dermatite alérgica à picada de pulga (DAPP) ou atopia", "Piodermite bacteriana, sarna (sarcóptica/demodécica) ou fungo", "Ferida traumática ou hot-spot (dermatite úmida aguda)"],
      cuidados: ["Impedir lambedura com colar elisabetano", "Manter área limpa e seca; registrar evolução fotográfica diária", "Solicitar raspado cutâneo ou citologia ao veterinário"],
    },
    cascos_locomocao: {
      hipoteses: ["Lesão em coxim/unha ou corpo estranho interdigital", "Entorse, luxação de patela ou displasia coxofemoral", "Dor articular inflamatória"],
      cuidados: ["Restringir saltos e corridas (repouso relativo)", "Inspecionar entre os dedos quanto a espinhos, carrapatos ou feridas", "Não administrar anti-inflamatórios humanos (tóxicos para cães)"],
    },
    respiracao_comportamento: {
      hipoteses: ["Traqueobronquite infecciosa (tosse dos canis)", "Alteração cardiorrespiratória ou estresse térmico", "Dor aguda ou alteração neurológica"],
      cuidados: ["Manter em local ventilado e calmo", "Contar frequência respiratória em repouso (normal: 15–30 mpm)", "Se houver língua arroxeada ou respiração de boca aberta em repouso, é emergência"],
    },
    ubere_abdomen: {
      hipoteses: ["Mastite em lactantes ou pseudociese", "Distensão abdominal / desconforto gastrointestinal", "Alteração uterina (piometra em fêmeas não castradas)"],
      cuidados: ["Checar secreção vulvar anormal ou febre", "Observar apetite, vômitos e consistência das fezes", "Em suspeita de piometra ou torção gástrica, procurar emergência veterinária imediata"],
    },
  },
  felino: {
    geral: {
      hipoteses: ["Dor oculta ou estresse ambiental felino", "Complexo respiratório felino, FIV/FeLV ou doença renal", "Obstrução urinária (emergência em machos!)"],
      cuidados: ["Checar imediatamente se o gato está urinando normalmente na caixa de areia", "Avaliar ingestão de água/alimento (gatos não podem jejuar > 24–48h por risco de lipidose hepática)", "Aferir temperatura (normal: 38,0–39,2°C)"],
    },
    olhos_mucosa: {
      hipoteses: ["Herpesvírus felino (rinotraqueíte) ou clamidiose", "Úlcera de córnea ou sequestro corneano (comum em Persas/Exóticos)", "Mucosa ictérica (amarelada) ou pálida"],
      cuidados: ["Higienizar secreções com soro fisiológico 0,9% morno", "Isolar de demais gatos do gatil se houver espirros/secreção", "Evitar qualquer medicação tópica sem avaliação oftálmica"],
    },
    pele_pelagem: {
      hipoteses: ["Dermatofitose (Microsporum canis — zoonose comum em gatis)", "Dermatite miliar por pulgas ou hipersensibilidade alimentar", "Acne felina ou abscesso de briga"],
      cuidados: ["Usar luvas ao manusear lesões circulares com queda de pelo", "Separar escovas/mantas e higienizar ambiente", "Solicitar exame com Lâmpada de Wood e cultura fúngica"],
    },
    cascos_locomocao: {
      hipoteses: ["Trauma em membro/unha encravada", "Osteocondrodisplasia (especialmente em Scottish Fold)", "Tromboembolismo ou dor articular"],
      cuidados: ["Manter em ambiente restrito sem locais altos para saltar", "Observar temperatura das almofadinhas plantares (frias + dor súbita = emergência)", "Nunca usar paracetamol ou ibuprofeno (altamente fatais em gatos)"],
    },
    respiracao_comportamento: {
      hipoteses: ["Asma felina ou complexo respiratório viral", "Efusão pleural / cardiomiopatia hipertrófica (HCM)", "Estresse ou dor aguda"],
      cuidados: ["Gato respirando de boca aberta em repouso é EMERGÊNCIA veterinária", "Reduzir manipulação para não agravar dispneia", "Manter ambiente fresco e sem poeira/perfumes"],
    },
    ubere_abdomen: {
      hipoteses: ["Mastite em matriz lactante ou hiperplasia mamária", "Constipação / megacólon ou acúmulo de líquido abdominal (PIF)", "Alteração gestacional / distocia"],
      cuidados: ["Observar mamas endurecidas, quentes ou doloridas", "Acompanhar ganho de peso diário dos filhotes se em lactação", "Acionar veterinário para ultrassom abdominal"],
    },
  },
  bovino: {
    geral: {
      hipoteses: ["Tristeza Parasitária Bovina (babesiose/anaplasmose)", "Estresse térmico (ITU elevado) ou déficit nutricional (ECC baixo)", "Infecção sistêmica, botulismo ou intoxicação por planta tóxica"],
      cuidados: ["Avaliar ECC (1–9), ruminação e temperatura retal (normal: 38,0–39,3°C)", "Garantir sombra e água limpa à vontade", "Separar no piquete-enfermaria para exame veterinário"],
    },
    olhos_mucosa: {
      hipoteses: ["Ceratoconjuntivite infecciosa bovina (olho rosa / Moraxella)", "Mucosa pálida ou ictérica (Tristeza Parasitária)", "Carcinoma ocular (comum em animais despigmentados)"],
      cuidados: ["Manter animal em área sombreada e com controle de moscas", "Avaliar necessidade de esfregaço sanguíneo pelo veterinário", "Registrar o lote para monitorar outros animais"],
    },
    pele_pelagem: {
      hipoteses: ["Infestação por carrapatos (Rhipicephalus microplus), berne ou mosca-dos-chifres", "Dermatofilose, fotossensibilização ou papilomatose", "Miíase (bicheira) em umbigo ou ferida"],
      cuidados: ["Inspecionar feridas quanto à presença de larvas (bicheira)", "Respeitar período de carência de ectoparasiticidas em gado de leite/corte", "Evitar sol forte em casos de fotossensibilização"],
    },
    cascos_locomocao: {
      hipoteses: ["Pododermatite infecciosa (frieira / footrot)", "Laminite por acidose ruminal (excesso de concentrado)", "Trauma articular ou fratura"],
      cuidados: ["Transferir para piso seco e macio (evitar barro/pedras)", "Avaliar casqueamento corretivo e pedilúvio preventivo no lote", "Revisar proporção volumoso/concentrado da dieta"],
    },
    respiracao_comportamento: {
      hipoteses: ["Complexo respiratório bovino (pneumonia em bezerros/confinamento)", "Timpanismo ruminal", "Alteração neurológica (raiva / polioencefalomalácia — usar EPI!)"],
      cuidados: ["ATENÇÃO: em sinais neurológicos ou salivação excessiva, NÃO colocar a mão na boca (risco de raiva) e acionar defesa sanitária/veterinário", "Monitorar temperatura e frequência respiratória", "Melhorar ventilação e reduzir poeira nas instalações"],
    },
    ubere_abdomen: {
      hipoteses: ["Mastite clínica ou subclínica em vacas de leite", "Retenção de placenta ou metrite pós-parto", "Timpanismo gasoso/espumoso"],
      cuidados: ["Realizar teste da caneca de fundo preto e CMT no leite", "Ordenhar vacas com mastite por último e respeitar descarte/carência", "Avaliar distensão do flanco esquerdo em suspeita de timpanismo"],
    },
  },
  ave: {
    geral: {
      hipoteses: ["Estresse térmico ou desidratação", "Coccidiose aviária ou verminose", "Doença infecciosa (coriza, Newcastle, bouba aviária)"],
      cuidados: ["Isolar imediatamente a ave prostrada do restante do lote", "Verificar consistência das fezes (sangue sugere coccidiose)", "Checar qualidade da água, ventilação e cama do galinheiro"],
    },
    olhos_mucosa: {
      hipoteses: ["Coriza infecciosa ou micoplasmose (inchaço facial/espuma ocular)", "Bouba aviária (lesões nodulares ao redor dos olhos/crista)", "Irritação por excesso de amônia na cama"],
      cuidados: ["Melhorar ventilação e trocar cama úmida para reduzir amônia", "Isolar aves com edema facial para frear contágio", "Consultar veterinário avícola antes de medicar lote poedeiro (carência de ovos)"],
    },
    pele_pelagem: {
      hipoteses: ["Piolhos, ácaros vermelhos (Dermanyssus) ou sarna escamosa nas pernas", "Picagem / canibalismo por superlotação ou déficit nutricional", "Lesões de bouba aviária"],
      cuidados: ["Inspecionar base das penas (cloaca e asas) e frestas dos poleiros à noite", "Verificar densidade de aves/m² e níveis de proteína/metionina", "Reduzir luminosidade excessiva em casos de bicagem"],
    },
    cascos_locomocao: {
      hipoteses: ["Pododermatite (bumblefoot / calo de pata)", "Sarna knemidocóptica (crostas nos pés)", "Deficiência de cálcio/vitamina D3 ou doença de Marek"],
      cuidados: ["Revisar altura e superfície dos poleiros (evitar lascas/arame)", "Manter cama seca e macia", "Avaliar suplementação mineral para poedeiras"],
    },
    respiracao_comportamento: {
      hipoteses: ["Doença respiratória crônica (Mycoplasma) ou bronquite infecciosa", "Coriza infecciosa (ronqueira e secreção nasal)", "Calor excessivo (ave ofegante de asas abertas)"],
      cuidados: ["Reforçar ventilação e água fresca com eletrólitos em dias quentes", "Isolar aves com estertores/ronqueira", "Registrar queda de postura na aba Produção & Lotes"],
    },
    ubere_abdomen: {
      hipoteses: ["Ovo preso (distocia ovípara)", "Peritonite por gema ou ascite", "Prolapso de cloaca em poedeiras"],
      cuidados: ["Em prolapso de cloaca, isolar imediatamente para evitar bicagem pelas outras aves", "Manter ave em local calmo, aquecido e úmido se houver suspeita de ovo preso", "Revisar nível de cálcio (calcário calcítico) e iluminação"],
    },
  },
};

function getFallbackClinicalProtocol(speciesId: string, area: AnatomicalAreaId) {
  const mappedSpecies =
    speciesId === "bubalino" || speciesId === "equino" || speciesId === "ovino" || speciesId === "caprino" || speciesId === "suino"
      ? "bovino"
      : speciesId === "pato"
        ? "ave"
        : SPECIES_CLINICAL_KB[speciesId]
          ? speciesId
          : "canino";

  const base = SPECIES_CLINICAL_KB[mappedSpecies][area];
  const extraHypotheses: string[] = [];
  const extraCare: string[] = [];

  if ((speciesId === "ovino" || speciesId === "caprino") && area === "olhos_mucosa") {
    extraHypotheses.unshift("Anemia por Haemonchus contortus — aplicar avaliação oficial FAMACHA (graus 1 a 5)");
    extraCare.unshift("Comparar a mucosa ocular com o cartão FAMACHA: tratar somente graus 4–5 (ou grau 3 com queda de ECC)");
  }
  if (speciesId === "equino" && area === "cascos_locomocao") {
    extraHypotheses.unshift("Laminite equina, abscesso de sola ou dor tendínea");
    extraCare.unshift("Palpar pulso digital nos boletos e temperatura dos cascos (pulso aumentado = urgência veterinária)");
  }
  if (speciesId === "coelho") {
    extraCare.unshift("Checar temperatura ambiente (acima de 28°C causa estresse térmico grave em coelhos) e se há consumo contínuo de feno");
  }

  return {
    hipoteses: [...extraHypotheses, ...base.hipoteses].slice(0, 4),
    cuidados: [...extraCare, ...base.cuidados].slice(0, 4),
  };
}

function detectUrgency(sintomas: string, area: AnatomicalAreaId): {
  nivelUrgencia: "baixa" | "moderada" | "alta";
  urgenciaLabel: string;
} {
  const norm = sintomas
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const highSignals =
    /(sangue|sangramento|convuls|desmai|nao respira|boca aberta|roxa|cianose|prostrad|nao levanta|parto|distocia|inchaco subito|timpanismo|nao urina|obstrucao|febre alta|branco|grau 5|morte)/.test(
      norm
    );
  if (highSignals) {
    return { nivelUrgencia: "alta", urgenciaLabel: "Alta — Avaliação Veterinária Prioritária" };
  }

  const modSignals =
    /(ferida|secrecao|mancando|claudic|diarreia|vomito|tosse|espirro|queda|apatia|magr|caroco|inchado|coceira|palida|olho fechado)/.test(
      norm
    );
  if (modSignals || area === "respiracao_comportamento" || area === "olhos_mucosa") {
    return { nivelUrgencia: "moderada", urgenciaLabel: "Moderada — Monitorar e Agendar Veterinário" };
  }

  return { nivelUrgencia: "baixa", urgenciaLabel: "Baixa — Observação & Manejo Preventivo" };
}

function buildHistoryAlerts(animal: Record<string, any>): string[] {
  const alerts: string[] = [];
  const activeDiseases = ((animal.historicoDoencas || []) as DiseaseRecord[]).filter(
    (d) => d.status !== "recuperado"
  );
  if (activeDiseases.length > 0) {
    alerts.push(
      `Doença(s) em acompanhamento no prontuário: ${activeDiseases.map((d) => `${d.nome} (${d.status})`).join(", ")}.`
    );
  }
  const recentMeds = ((animal.historicoMedicamentos || []) as MedicationRecord[]).slice(0, 3);
  if (recentMeds.length > 0) {
    alerts.push(
      `Medicamentos recentes registrados: ${recentMeds.map((m) => `${m.remedio} (${m.dataAplicacao})`).join(", ")} — informe ao veterinário para evitar interações ou sobreposição de dose.`
    );
  }
  const withCarencia = recentMeds.filter((m) => m.carenciaDias > 0);
  if (withCarencia.length > 0) {
    alerts.push(
      `Atenção ao período de carência sanitária ativo: ${withCarencia.map((m) => `${m.remedio} (${m.carenciaDias}d)`).join(", ")}.`
    );
  }
  return alerts;
}

/**
 * Tenta análise multimodal real (Foto ou Frame de Vídeo + Prontuário anônimo) via Gemini 2.5 Flash.
 */
async function tryGeminiMultimodalHealth(params: {
  animal: Record<string, any>;
  areaLabel: string;
  sintomas: string;
  mediaType: "image" | "video";
  imageBase64?: string;
  mimeType?: string;
}): Promise<Partial<HealthAiAnalysisRecord> | null> {
  const cfg = getGeminiConfig();
  if (!cfg.enabled || !cfg.apiKey.trim() || !params.imageBase64) return null;

  const apiKey = cfg.apiKey.trim();
  const modelName = cfg.model || DEFAULT_GEMINI_MODEL;

  const sp = getSpeciesInfo(params.animal.especie);
  const diseasesSummary = ((params.animal.historicoDoencas || []) as DiseaseRecord[])
    .slice(0, 5)
    .map((d) => `${d.nome} (${d.dataInicio}, ${d.status})`)
    .join("; ");
  const medsSummary = ((params.animal.historicoMedicamentos || []) as MedicationRecord[])
    .slice(0, 5)
    .map((m) => `${m.remedio} em ${m.dataAplicacao} por ${m.motivo}`)
    .join("; ");

  const prompt = `Você é uma IA especialista em Medicina Veterinária e Zootecnia (apoio à triagem — NÃO substitui exame presencial nem prescreve medicamentos controlados).
Analise a ${params.mediaType === "video" ? "captura de vídeo" : "imagem"} deste animal:
- Espécie: ${sp.label}
- Raça: ${params.animal.raca || "Não informada"}
- Sexo: ${params.animal.sexo === "M" ? "Macho" : "Fêmea"} | Peso: ${params.animal.peso || "?"} kg
- Região analisada: ${params.areaLabel}
- Sintomas relatados: ${params.sintomas || "Nenhum sintoma específico relatado"}
- Histórico de doenças: ${diseasesSummary || "Sem histórico prévio"}
- Medicamentos já tomados: ${medsSummary || "Nenhum registrado"}

Retorne EXCLUSIVAMENTE um JSON válido com estas chaves:
{
  "nivelUrgencia": "baixa" | "moderada" | "alta",
  "resumoClinico": "Descrição objetiva do que é observado na imagem + correlação com espécie e histórico (2-3 frases)",
  "hipotesesTecnicas": ["até 3 hipóteses técnicas plausíveis"],
  "cuidadosImediatos": ["até 3 cuidados imediatos seguros de manejo"],
  "perguntasVeterinario": ["2 perguntas práticas para levar ao médico veterinário"],
  "sinaisEmergencia": ["2 sinais de alarme que exigem atendimento imediato"]
}`;

  try {
    const result = await callGeminiGenerateContent({
      apiKey,
      preferredModel: modelName,
      timeoutMs: 28000,
      body: {
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: params.mimeType || "image/jpeg",
                  data: params.imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json",
        },
      },
    });

    if (!result.ok) return null;
    const rawText = result.json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed.resumoClinico !== "string") return null;

    const urg: "baixa" | "moderada" | "alta" =
      parsed.nivelUrgencia === "alta" || parsed.nivelUrgencia === "moderada"
        ? parsed.nivelUrgencia
        : "baixa";

    return {
      engine: "gemini-multimodal",
      nivelUrgencia: urg,
      urgenciaLabel:
        urg === "alta"
          ? "Alta — Avaliação Veterinária Prioritária"
          : urg === "moderada"
            ? "Moderada — Monitorar e Agendar Veterinário"
            : "Baixa — Observação & Manejo Preventivo",
      resumoClinico: parsed.resumoClinico,
      hipotesesTecnicas: Array.isArray(parsed.hipotesesTecnicas) ? parsed.hipotesesTecnicas : [],
      cuidadosImediatos: Array.isArray(parsed.cuidadosImediatos) ? parsed.cuidadosImediatos : [],
      perguntasVeterinario: Array.isArray(parsed.perguntasVeterinario)
        ? parsed.perguntasVeterinario
        : [],
      sinaisEmergencia: Array.isArray(parsed.sinaisEmergencia) ? parsed.sinaisEmergencia : [],
    };
  } catch {
    return null;
  }
}

/**
 * Executa a Análise de Saúde Animal por Imagem ou Vídeo (Multimodal Gemini + Motor Clínico Local).
 */
export async function analyzeAnimalMediaHealth(params: {
  animal: Record<string, any>;
  area: AnatomicalAreaId;
  sintomas?: string;
  mediaType: "image" | "video";
  mediaPreviewUri?: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<HealthAiAnalysisRecord> {
  const areaObj =
    ANATOMICAL_AREAS.find((a) => a.id === params.area) || ANATOMICAL_AREAS[0];
  const sp = getSpeciesInfo(params.animal.especie);
  const sintomas = String(params.sintomas || "").trim();
  const alertasHistorico = buildHistoryAlerts(params.animal);

  // 1) Tenta IA Multimodal Gemini 2.5 Flash quando configurada e online
  const cloud = await tryGeminiMultimodalHealth({
    animal: params.animal,
    areaLabel: areaObj.label,
    sintomas,
    mediaType: params.mediaType,
    imageBase64: params.imageBase64,
    mimeType: params.mimeType,
  });

  if (cloud && cloud.resumoClinico) {
    return {
      id: makeId("aihealth"),
      data: todayIso(),
      mediaType: params.mediaType,
      mediaPreviewUri: params.mediaPreviewUri,
      area: areaObj.id,
      areaLabel: areaObj.label,
      sintomasRelatados: sintomas,
      engine: "gemini-multimodal",
      nivelUrgencia: cloud.nivelUrgencia || "moderada",
      urgenciaLabel: cloud.urgenciaLabel || "Moderada",
      resumoClinico: cloud.resumoClinico,
      hipotesesTecnicas: cloud.hipotesesTecnicas || [],
      cuidadosImediatos: cloud.cuidadosImediatos || [],
      alertasHistorico,
      perguntasVeterinario: cloud.perguntasVeterinario || [],
      sinaisEmergencia: cloud.sinaisEmergencia || [],
    };
  }

  // 2) Motor Especializado Local (Offline-First / R$ 0,00)
  const protocol = getFallbackClinicalProtocol(params.animal.especie || "bovino", areaObj.id);
  const urgency = detectUrgency(sintomas, areaObj.id);

  const resumoClinico = `Triagem técnica registrada via ${
    params.mediaType === "video" ? "vídeo" : "foto"
  } para ${sp.label}${params.animal.raca ? ` (${params.animal.raca})` : ""} com foco em "${
    areaObj.label
  }". ${
    sintomas
      ? `Sinais informados: "${sintomas}".`
      : "Sem sintomas agudos relatados — recomendação preventiva e acompanhamento fotográfico."
  }`;

  return {
    id: makeId("aihealth"),
    data: todayIso(),
    mediaType: params.mediaType,
    mediaPreviewUri: params.mediaPreviewUri,
    area: areaObj.id,
    areaLabel: areaObj.label,
    sintomasRelatados: sintomas,
    engine: "vet-ai-local",
    nivelUrgencia: urgency.nivelUrgencia,
    urgenciaLabel: urgency.urgenciaLabel,
    resumoClinico,
    hipotesesTecnicas: protocol.hipoteses,
    cuidadosImediatos: protocol.cuidados,
    alertasHistorico,
    perguntasVeterinario: [
      `Há indicação de exame complementar (hemograma, raspado, ultrassom ou OPG) para ${areaObj.label.toLowerCase()}?`,
      "Existe necessidade de isolar este animal do restante do lote/criadouro ou ajustar dieta/vacinação?",
    ],
    sinaisEmergencia: [
      "Prostração severa, dificuldade respiratória, mucosa branca/arroxeada ou febre persistente.",
      "Parada de ingestão de água/alimento (> 24h), sangramento ativo ou piora rápida nas próximas horas.",
    ],
  };
}
