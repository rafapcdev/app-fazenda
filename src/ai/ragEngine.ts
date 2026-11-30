import { FARMCARE_KNOWLEDGE_BASE, type KnowledgeDoc } from "./knowledgeBase";
import { buildCreationAnalytics } from "../analytics/farmCharts";
import { getLowStockAlerts } from "../../functions/farmOperations";
import { callGeminiGenerateContent, DEFAULT_GEMINI_MODEL, getGeminiConfig } from "./geminiConfig";

export type AssistantRole = "criador" | "veterinario";

export interface ConversationTurn {
  sender: "user" | "bot";
  text: string;
}

export interface ChatAttachment {
  mediaType: "image" | "video";
  uri: string;
  base64?: string;
  mimeType?: string;
  fileName?: string;
  durationSec?: number;
}

export interface RagRetrievalMatch {
  doc: KnowledgeDoc;
  score: number;
}

export interface AnonymizedFarmContext {
  totalCriadouros: number;
  totalAnimaisELotes: number;
  especiesResumo: string;
  femeasPrenhas: number;
  taxaPrenhezPct: number;
  alertasEstoqueBaixo: number;
  itensEstoqueBaixoNomes: string[];
  encomendasAbertas: number;
  volumeNegociosBrl: number;
  lucroEstimadoBrl: number;
  margemLucroPct: number;
}

export interface AssistantReply {
  answer: string;
  engine: "rag-local" | "firebase-ai-gemini";
  modelUsed?: string;
  cloudFallbackReason?: "no_api_key" | "disabled" | "network_or_quota";
  sources: Array<{ id: string; title: string; category: string }>;
  suggestedActions: Array<{ label: string; route: string }>;
  includesVetDisclaimer: boolean;
}

const STOPWORDS_PT = new Set([
  "a", "o", "as", "os", "um", "uma", "uns", "umas", "de", "da", "do", "das", "dos",
  "em", "no", "na", "nos", "nas", "por", "para", "pra", "com", "sem", "sob", "sobre",
  "e", "ou", "mas", "que", "qual", "quais", "como", "onde", "quando", "se", "eu", "meu",
  "minha", "meus", "minhas", "seu", "sua", "ter", "fazer", "usar", "pode", "posso",
  "esta", "este", "isso", "aqui", "la", "ser", "foi", "sao", "tem", "mais", "muito",
]);

export function tokenizePt(text: string): string[] {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS_PT.has(w));
}

/**
 * Retriever RAG local (BM25 simplificado) que roda em < 5 ms 100% offline no aparelho.
 */
export function retrieveRelevantDocs(
  query: string,
  topK = 3,
  docs: KnowledgeDoc[] = FARMCARE_KNOWLEDGE_BASE
): RagRetrievalMatch[] {
  const qTokens = tokenizePt(query);
  if (qTokens.length === 0) return [];

  const N = docs.length;
  const docTokensList = docs.map((d) => ({
    doc: d,
    titleTokens: tokenizePt(d.title),
    kwTokens: d.keywords.flatMap((k) => tokenizePt(k)),
    bodyTokens: tokenizePt(d.content),
  }));

  const avgBodyLen =
    docTokensList.reduce((acc, item) => acc + item.bodyTokens.length, 0) / Math.max(1, N);

  const df = new Map<string, number>();
  for (const term of new Set(qTokens)) {
    let count = 0;
    for (const item of docTokensList) {
      if (
        item.titleTokens.includes(term) ||
        item.kwTokens.includes(term) ||
        item.bodyTokens.includes(term)
      ) {
        count += 1;
      }
    }
    df.set(term, count);
  }

  const k1 = 1.4;
  const b = 0.75;

  const scored: RagRetrievalMatch[] = [];
  for (const item of docTokensList) {
    let score = 0;
    const dl = Math.max(1, item.bodyTokens.length);

    for (const term of qTokens) {
      const termDf = df.get(term) || 0;
      if (termDf === 0) continue;
      const idf = Math.log(1 + (N - termDf + 0.5) / (termDf + 0.5));

      const tfBody = item.bodyTokens.filter((t) => t === term).length;
      const tfTitle = item.titleTokens.filter((t) => t === term).length;
      const tfKw = item.kwTokens.filter((t) => t === term || t.startsWith(term) || term.startsWith(t)).length;

      const bm25Body =
        tfBody > 0 ? (tfBody * (k1 + 1)) / (tfBody + k1 * (1 - b + (b * dl) / avgBodyLen)) : 0;

      score += idf * (bm25Body + tfTitle * 2.4 + tfKw * 2.0);
    }

    if (score > 0.25) {
      scored.push({ doc: item.doc, score: Number(score.toFixed(3)) });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

/**
 * Constrói snapshot 100% ANONIMIZADO do criadouro/plantel (LGPD Art. 6º, III):
 * NUNCA inclui nome do dono, e-mail, telefone, endereço ou dados de clientes.
 */
export function buildAnonymizedFarmContext(params: {
  farms?: Array<Record<string, any>>;
  animals?: Array<Record<string, any>>;
}): AnonymizedFarmContext {
  const farms = params.farms || [];
  const animals = (params.animals || []).filter((a) => a.status !== "obito");
  const analytics = buildCreationAnalytics({ animals, farms });

  const allLowStocks = farms.flatMap((f) => getLowStockAlerts(f.stocksExploracao || []));
  const encomendasAbertas = farms.reduce(
    (acc, f) =>
      acc +
      (f.encomendas || []).filter(
        (o: any) => o.statusPedido === "pendente" || o.statusPedido === "em_preparacao"
      ).length,
    0
  );

  const femeasPrenhas = animals.filter((a) => a.sexo !== "M" && a.prenha).length;
  const taxaPrenhezPct =
    analytics.reproductionRates.find((r) => r.id === "prenhez")?.percent || 0;

  const especiesResumo =
    analytics.speciesDistribution.length > 0
      ? analytics.speciesDistribution.map((s) => `${s.label} (${s.value} / ${s.percent}%)`).join(", ")
      : "Nenhum animal/lote cadastrado ainda";

  return {
    totalCriadouros: farms.length,
    totalAnimaisELotes: analytics.totalAnimalsAndBatches,
    especiesResumo,
    femeasPrenhas,
    taxaPrenhezPct,
    alertasEstoqueBaixo: allLowStocks.length,
    itensEstoqueBaixoNomes: allLowStocks.slice(0, 5).map((i: any) => String(i.nome || "Item")),
    encomendasAbertas,
    volumeNegociosBrl: analytics.financialBreakdown.volumeNegocios,
    lucroEstimadoBrl: analytics.financialBreakdown.lucroEstimado,
    margemLucroPct: analytics.financialBreakdown.margemLucroPct,
  };
}

function isPriorityOrDiagnosticQuery(query: string): boolean {
  const norm = query
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return /(prioridade|prioridades|resumo|hoje|diagnostico|como esta|minha criacao|meu plantel|status|alerta)/.test(
    norm
  );
}

export function buildLocalRagAnswer(params: {
  query: string;
  role: AssistantRole;
  matches: RagRetrievalMatch[];
  context: AnonymizedFarmContext;
  attachment?: ChatAttachment;
}): AssistantReply {
  const { query, role, matches, context, attachment } = params;
  const lines: string[] = [];
  const wantsDiagnostic = isPriorityOrDiagnosticQuery(query);
  let includesVetDisclaimer =
    role === "veterinario" ||
    Boolean(attachment) ||
    matches.some((m) => m.doc.category === "veterinario");

  if (attachment) {
    const mediaLabel = attachment.mediaType === "video" ? "vídeo" : "imagem";
    lines.push(
      `📸 **Mídia recebida (${mediaLabel}) — Triagem Orientativa Local:**`
    );
    lines.push(
      "Para análise visual completa por IA (lesões, postura, escore corporal, mucosas e ambiente), ative o **Modo Híbrido Gemini** em **Configurar Gemini**."
    );
    lines.push(
      "Enquanto isso, observe pontos-chave no animal: **postura/locomoção**, **cor das mucosas** (olhos/gengiva), **integridade da pele/pelagem**, **respiração** e **apetite/hidratação**."
    );
    lines.push(
      "💡 *Dica:* para gravar essa análise permanentemente no histórico clínico do animal (com PDF A4), use também a aba **IA Foto/Vídeo** dentro do **Prontuário** do animal."
    );
    lines.push("");
  }

  if (wantsDiagnostic) {
    lines.push("📋 **Diagnóstico Rápido da sua Exploração (dados locais):**");
    lines.push(
      `• **Plantel:** ${context.totalCriadouros} criadouro(s), ${context.totalAnimaisELotes} animais/unidades (${context.especiesResumo}).`
    );
    lines.push(
      `• **Reprodução:** ${context.femeasPrenhas} fêmea(s) prenha(s) (taxa de prenhez ${context.taxaPrenhezPct}%).`
    );
    if (context.alertasEstoqueBaixo > 0) {
      lines.push(
        `• ⚠️ **Atenção — Stocks baixos (${context.alertasEstoqueBaixo}):** ${context.itensEstoqueBaixoNomes.join(", ")}. Recomendo repor antes de faltar no manejo.`
      );
    } else {
      lines.push("• ✅ **Stocks:** nenhum item abaixo do limiar mínimo no momento.");
    }
    if (context.encomendasAbertas > 0) {
      lines.push(
        `• 📦 **Vendas:** ${context.encomendasAbertas} encomenda(s) aberta(s) para preparo/entrega. Lucro estimado: R$ ${context.lucroEstimadoBrl.toFixed(2).replace(".", ",")} (${context.margemLucroPct}%).`
      );
    }
    lines.push("");
  }

  if (matches.length > 0) {
    const intro =
      role === "veterinario"
        ? "🩺 **Orientação Técnica (RAG FarmCare — Modo Veterinário):**"
        : "🌿 **Guia Prático FarmCare:**";
    lines.push(intro);
    lines.push("");

    matches.forEach((m, idx) => {
      lines.push(`**${idx + 1}. ${m.doc.title}**`);
      lines.push(m.doc.content);
      if (idx < matches.length - 1) lines.push("");
    });
  } else if (!wantsDiagnostic && !attachment) {
    includesVetDisclaimer = role === "veterinario";
    lines.push(
      "Não encontrei um guia exato para essa frase na base local. Você pode perguntar sobre:"
    );
    lines.push(
      "• **Uso do app:** criar criadouro, ViaCEP/CNPJ, Loja Online com QR Code, exportar PDF, anexos SISBOV, BOS por voz ou LGPD."
    );
    lines.push(
      "• **Técnico / Vet:** FAMACHA (ovinos/caprinos), ECC e EPMURAS (bovinos/búfalos), código EMS e COI (gatos/cães), incubação de ovos (galinhas/patos), estresse térmico (ITU) ou sinais de alerta no parto."
    );
  }

  if (includesVetDisclaimer) {
    lines.push("");
    lines.push(
      "⚕️ *Nota técnica (CRMV): este assistente apoia a organização e triagem zootécnica, não substituindo exame clínico presencial nem prescrição por Médico Veterinário.*"
    );
  }

  const actionsMap = new Map<string, string>();
  for (const m of matches) {
    if (m.doc.actionRoute && m.doc.actionLabel) {
      actionsMap.set(m.doc.actionRoute, m.doc.actionLabel);
    }
  }

  return {
    answer: lines.join("\n").trim(),
    engine: "rag-local",
    sources: matches.map((m) => ({
      id: m.doc.id,
      title: m.doc.title,
      category: m.doc.category,
    })),
    suggestedActions: Array.from(actionsMap.entries()).map(([route, label]) => ({
      route,
      label,
    })),
    includesVetDisclaimer,
  };
}

/**
 * Tenta enriquecer a resposta usando a API Gemini Developer (gemini-2.5-flash)
 * com os trechos do RAG local e contexto anônimo do criadouro (zero PII).
 * Se `EXPO_PUBLIC_GEMINI_API_KEY` não estiver definida ou estiver offline,
 * retorna null para fallback instantâneo e gratuito no RAG Local.
 */
async function tryCloudGeminiRag(params: {
  query: string;
  role: AssistantRole;
  matches: RagRetrievalMatch[];
  context: AnonymizedFarmContext;
  history?: ConversationTurn[];
  attachment?: ChatAttachment;
}): Promise<{ text: string; model: string } | { errorReason: "no_api_key" | "disabled" | "network_or_quota" }> {
  const cfg = getGeminiConfig();
  if (!cfg.enabled) return { errorReason: "disabled" };
  if (!cfg.apiKey.trim()) return { errorReason: "no_api_key" };

  const modelName = cfg.model || DEFAULT_GEMINI_MODEL;

  const ragContext = params.matches
    .map((m, i) => `[Fonte ${i + 1}: ${m.doc.title}]\n${m.doc.content}`)
    .join("\n\n");

  const systemPrompt =
    params.role === "veterinario"
      ? "Você é um copiloto técnico especialista em Medicina Veterinária, Zootecnia e gestão de criações do app FarmCare. " +
        "Use os trechos recuperados do RAG local quando pertinentes e complemente livremente com seu conhecimento veterinário/zootécnico quando a base local não cobrir a dúvida. " +
        "Quando o usuário enviar uma foto ou captura de vídeo de um animal/instalação, descreva objetivamente o que observa (espécie/raça aparente, condição corporal, postura, pele/pelagem, lesões ou manejo), liste hipóteses técnicas plausíveis, cuidados imediatos seguros e sinais de alarme. " +
        "Responda em português do Brasil, de forma estruturada, prática e ética: NUNCA prescreva dosagens definitivas de medicamentos controlados sem exame presencial; destaque sempre sinais de emergência que exigem atendimento presencial por Médico Veterinário (CRMV)."
      : "Você é o assistente inteligente do app FarmCare para donos de fazendas, canis, gatis, haras, aviários, apiários e criadouros. " +
        "Use os trechos recuperados do RAG local para explicar recursos do app e complemente com seu conhecimento de manejo animal, nutrição, sanidade e gestão rural quando a base local não tiver dados suficientes. " +
        "Quando o usuário enviar uma foto ou captura de vídeo de um animal ou criadouro, avalie visualmente o que aparece com linguagem clara e prática, sugira cuidados imediatos seguros e oriente o que informar ao veterinário. " +
        "Responda em português do Brasil, de forma clara, acolhedora e objetiva. Para dúvidas de saúde animal, inclua lembrete breve de avaliação presencial por Médico Veterinário (CRMV).";

  const recentHistory = (params.history || [])
    .filter((m) => m && typeof m.text === "string" && m.text.trim().length > 0)
    .slice(-6)
    .map((m) => ({
      role: m.sender === "user" ? "user" : "model",
      parts: [{ text: m.text.slice(0, 700) }],
    }));

  const hasMedia = Boolean(params.attachment?.base64);
  const mediaNote = params.attachment
    ? `\nMÍDIA ANEXADA PELO USUÁRIO: ${
        params.attachment.mediaType === "video"
          ? `Quadro extraído de vídeo${params.attachment.durationSec ? ` (${params.attachment.durationSec}s)` : ""}`
          : "Foto enviada no chat"
      }. Analise visualmente a mídia anexada antes de responder.\n`
    : "";

  const userTurnPrompt = `CONTEXTO ANONIMIZADO DO CRIADOURO (sem PII):
- Criadouros: ${params.context.totalCriadouros}
- Animais e lotes ativos: ${params.context.totalAnimaisELotes} (${params.context.especiesResumo})
- Fêmeas prenhas: ${params.context.femeasPrenhas} (taxa ${params.context.taxaPrenhezPct}%)
- Alertas de stock abaixo do mínimo: ${params.context.alertasEstoqueBaixo}${
    params.context.itensEstoqueBaixoNomes.length > 0
      ? ` (${params.context.itensEstoqueBaixoNomes.join(", ")})`
      : ""
  }
- Encomendas abertas: ${params.context.encomendasAbertas} | Lucro estimado: R$ ${params.context.lucroEstimadoBrl.toFixed(2)} (${params.context.margemLucroPct}%)
${mediaNote}
TRECHOS RECUPERADOS DO MANUAL E BIBLIOTECA DO APP (RAG LOCAL):
${ragContext || "Nenhum trecho específico encontrado na base local — utilize seu conhecimento especialista para ajudar o usuário."}

PERGUNTA ATUAL DO USUÁRIO:
${
  params.query.trim() ||
  (params.attachment?.mediaType === "video"
    ? "Analise este vídeo do meu animal/criação e dê orientações de saúde e manejo."
    : "Analise esta imagem do meu animal/criação e dê orientações de saúde e manejo.")
}

Responda de forma clara, estruturada com tópicos curtos e prática em português (máximo 280 palavras).`;

  const userParts: Array<Record<string, any>> = [{ text: userTurnPrompt }];
  if (hasMedia && params.attachment?.base64) {
    userParts.push({
      inline_data: {
        mime_type: params.attachment.mimeType || "image/jpeg",
        data: params.attachment.base64,
      },
    });
  }

  try {
    const result = await callGeminiGenerateContent({
      apiKey: cfg.apiKey.trim(),
      preferredModel: modelName,
      timeoutMs: 28000,
      body: {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [
          ...recentHistory,
          { role: "user", parts: userParts },
        ],
        generationConfig: { temperature: 0.35, maxOutputTokens: 760 },
      },
    });

    if (!result.ok) return { errorReason: "network_or_quota" };
    const text = result.json?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text || "")
      .join("")
      .trim();

    if (!text) return { errorReason: "network_or_quota" };
    return { text, model: result.model };
  } catch {
    return { errorReason: "network_or_quota" };
  }
}

/**
 * Ponto único do Assistente IA FarmCare:
 * 1) Recupera documentos via RAG Local BM25 + Contexto Anonimizado (LGPD);
 * 2) Se `useCloudAi === true` e houver chave Gemini configurada (no app ou .env),
 *    enriquece via Modo Híbrido Gemini (texto + foto/vídeo) com histórico conversacional;
 * 3) Caso offline ou sem chave, entrega resposta completa do RAG Local (R$ 0,00).
 */
export async function askFarmCareAssistant(params: {
  query: string;
  role?: AssistantRole;
  farms?: Array<Record<string, any>>;
  animals?: Array<Record<string, any>>;
  useCloudAi?: boolean;
  history?: ConversationTurn[];
  attachment?: ChatAttachment;
}): Promise<AssistantReply> {
  const role: AssistantRole = params.role || "criador";
  const effectiveQuery =
    String(params.query || "").trim() ||
    (params.attachment
      ? params.attachment.mediaType === "video"
        ? "Analise este vídeo do animal"
        : "Analise esta imagem do animal"
      : "");

  const matches = retrieveRelevantDocs(effectiveQuery, 3);
  const context = buildAnonymizedFarmContext({
    farms: params.farms,
    animals: params.animals,
  });

  const localReply = buildLocalRagAnswer({
    query: effectiveQuery,
    role,
    matches,
    context,
    attachment: params.attachment,
  });

  if (params.useCloudAi) {
    const cloudResult = await tryCloudGeminiRag({
      query: effectiveQuery,
      role,
      matches,
      context,
      history: params.history,
      attachment: params.attachment,
    });
    if ("text" in cloudResult) {
      return {
        ...localReply,
        answer: cloudResult.text,
        engine: "firebase-ai-gemini",
        modelUsed: cloudResult.model,
      };
    }
    return {
      ...localReply,
      cloudFallbackReason: cloudResult.errorReason,
    };
  }

  return {
    ...localReply,
    cloudFallbackReason: "disabled",
  };
}
