import { Platform, Share } from "react-native";
import type { CreationAnalytics } from "../analytics/farmCharts";
import type { EmsDecodedResult } from "../tools/emsCatalog";

export interface PdfKpi {
  label: string;
  value: string;
  sub?: string;
}

export interface PdfBarItem {
  label: string;
  percent: number;
  detail?: string;
  color?: string;
}

export interface PdfTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface PdfTextBlock {
  title: string;
  content: string;
  monospace?: boolean;
}

export interface PdfDocumentData {
  title: string;
  subtitle?: string;
  farmName?: string;
  generatedAt?: string;
  kpis?: PdfKpi[];
  barsTitle?: string;
  bars?: PdfBarItem[];
  tables?: PdfTable[];
  textBlocks?: PdfTextBlock[];
  footerNote?: string;
}

export function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtNowBr(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

function fmtMoney(v: unknown): string {
  const num = Number(v) || 0;
  return `R$ ${num.toFixed(2).replace(".", ",")}`;
}

/**
 * Gera documento HTML A4 pronto para impressão / Salvar como PDF com identidade visual FarmCare.
 */
export function buildPdfHtmlDocument(data: PdfDocumentData): string {
  const issuedAt = data.generatedAt || fmtNowBr();

  const kpisHtml =
    data.kpis && data.kpis.length > 0
      ? `<div class="kpi-grid">${data.kpis
          .map(
            (k) => `
          <div class="kpi-card">
            <div class="kpi-label">${escapeHtml(k.label)}</div>
            <div class="kpi-value">${escapeHtml(k.value)}</div>
            ${k.sub ? `<div class="kpi-sub">${escapeHtml(k.sub)}</div>` : ""}
          </div>`
          )
          .join("")}</div>`
      : "";

  const barsHtml =
    data.bars && data.bars.length > 0
      ? `<div class="section">
          <h2>${escapeHtml(data.barsTitle || "Indicadores & Porcentagens")}</h2>
          ${data.bars
            .map((b) => {
              const safePct = Math.max(0, Math.min(100, Number(b.percent) || 0));
              const color = b.color || "#1F5E3B";
              return `
              <div class="bar-item">
                <div class="bar-head">
                  <span>${escapeHtml(b.label)}</span>
                  <strong style="color:${escapeHtml(color)}">${safePct}%</strong>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${safePct}%;background:${escapeHtml(color)}"></div>
                </div>
                ${b.detail ? `<div class="bar-detail">${escapeHtml(b.detail)}</div>` : ""}
              </div>`;
            })
            .join("")}
        </div>`
      : "";

  const tablesHtml = (data.tables || [])
    .map(
      (tbl) => `
      <div class="section">
        <h2>${escapeHtml(tbl.title)}</h2>
        <table>
          <thead>
            <tr>${tbl.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${
              tbl.rows.length > 0
                ? tbl.rows
                    .map(
                      (row) =>
                        `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
                    )
                    .join("")
                : `<tr><td colspan="${Math.max(1, tbl.headers.length)}" class="empty-row">Nenhum registro encontrado.</td></tr>`
            }
          </tbody>
        </table>
      </div>`
    )
    .join("");

  const textBlocksHtml = (data.textBlocks || [])
    .map(
      (blk) => `
      <div class="section">
        <h2>${escapeHtml(blk.title)}</h2>
        <div class="${blk.monospace ? "pre-block" : "text-block"}">${escapeHtml(blk.content)}</div>
      </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(data.title)} — FarmCare</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #14221A;
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      font-size: 12px;
      line-height: 1.45;
    }
    .header {
      background: #1F5E3B;
      color: #FFFFFF;
      padding: 18px 20px;
      border-radius: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .brand { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; opacity: 0.85; font-weight: 700; }
    .header h1 { margin: 4px 0 2px; font-size: 20px; font-weight: 800; }
    .header-sub { font-size: 12px; opacity: 0.9; }
    .meta { text-align: right; font-size: 11px; opacity: 0.9; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi-card {
      border: 1px solid #DCE5DC;
      background: #F5F7F4;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .kpi-label { font-size: 10.5px; color: #4B5E53; font-weight: 700; text-transform: uppercase; }
    .kpi-value { font-size: 17px; font-weight: 800; color: #1F5E3B; margin-top: 3px; }
    .kpi-sub { font-size: 10.5px; color: #7A8E82; margin-top: 2px; }
    .section {
      border: 1px solid #DCE5DC;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 14px;
      page-break-inside: avoid;
    }
    .section h2 {
      margin: 0 0 10px;
      font-size: 14px;
      font-weight: 800;
      color: #144028;
      border-bottom: 1px solid #EEF2EC;
      padding-bottom: 6px;
    }
    .bar-item { margin-bottom: 9px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; margin-bottom: 3px; }
    .bar-track { height: 9px; background: #EEF2EC; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .bar-detail { font-size: 10.5px; color: #7A8E82; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th {
      background: #E7F4EC;
      color: #144028;
      text-align: left;
      padding: 7px 8px;
      font-weight: 800;
      border-bottom: 1.5px solid #B9DEC8;
    }
    td { padding: 7px 8px; border-bottom: 1px solid #EEF2EC; vertical-align: top; }
    tr:nth-child(even) td { background: #FAFBF9; }
    .empty-row { text-align: center; color: #7A8E82; font-style: italic; padding: 12px; }
    .pre-block {
      white-space: pre-wrap;
      font-family: "Consolas", "Courier New", monospace;
      font-size: 11px;
      background: #F5F7F4;
      padding: 12px;
      border-radius: 8px;
      border: 1px solid #DCE5DC;
    }
    .text-block { white-space: pre-wrap; font-size: 12px; }
    .footer {
      margin-top: 16px;
      padding-top: 10px;
      border-top: 1px solid #DCE5DC;
      font-size: 10.5px;
      color: #7A8E82;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">FarmCare • Gestão de Criação & Exploração</div>
      <h1>${escapeHtml(data.title)}</h1>
      ${data.subtitle ? `<div class="header-sub">${escapeHtml(data.subtitle)}</div>` : ""}
    </div>
    <div class="meta">
      ${data.farmName ? `<div><strong>${escapeHtml(data.farmName)}</strong></div>` : ""}
      <div>Emitido em ${escapeHtml(issuedAt)}</div>
    </div>
  </div>
  ${kpisHtml}
  ${barsHtml}
  ${tablesHtml}
  ${textBlocksHtml}
  <div class="footer">
    <span>${escapeHtml(data.footerNote || "Documento gerado automaticamente pelo aplicativo FarmCare.")}</span>
    <span>${escapeHtml(issuedAt)}</span>
  </div>
</body>
</html>`;
}

/**
 * Monta versão textual limpa como fallback para compartilhamento em dispositivos sem impressão direta.
 */
export function buildPdfPlainTextFallback(data: PdfDocumentData): string {
  const lines: string[] = [
    `=== ${data.title} (FarmCare) ===`,
    data.farmName ? `Criadouro: ${data.farmName}` : "",
    data.subtitle ? data.subtitle : "",
    "",
  ].filter(Boolean);

  if (data.kpis?.length) {
    lines.push("RESUMO:");
    data.kpis.forEach((k) => lines.push(`• ${k.label}: ${k.value}${k.sub ? ` (${k.sub})` : ""}`));
    lines.push("");
  }

  if (data.bars?.length) {
    lines.push(`${(data.barsTitle || "PORCENTAGENS").toUpperCase()}:`);
    data.bars.forEach((b) =>
      lines.push(`• ${b.label}: ${b.percent}%${b.detail ? ` — ${b.detail}` : ""}`)
    );
    lines.push("");
  }

  for (const tbl of data.tables || []) {
    lines.push(tbl.title.toUpperCase() + ":");
    lines.push(tbl.headers.join(" | "));
    tbl.rows.forEach((r) => lines.push(r.join(" | ")));
    lines.push("");
  }

  for (const blk of data.textBlocks || []) {
    lines.push(blk.title.toUpperCase() + ":");
    lines.push(blk.content);
    lines.push("");
  }

  return lines.join("\n").trim();
}

/**
 * Dispara a exportação em PDF:
 * - Web: cria iframe oculto com documento A4 estilizado e aciona diálogo nativo "Salvar como PDF".
 * - Mobile (Android/iOS): usa Share nativo com o relatório estruturado.
 */
export async function exportDocumentToPdf(data: PdfDocumentData): Promise<{ ok: boolean; mode: "web-print" | "mobile-share" }> {
  const html = buildPdfHtmlDocument(data);

  if (Platform.OS === "web" && typeof document !== "undefined") {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (frameDoc) {
      frameDoc.open();
      frameDoc.write(html);
      frameDoc.close();

      await new Promise<void>((resolve) => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }, 1200);
            resolve();
          }
        }, 250);
      });

      return { ok: true, mode: "web-print" };
    }
  }

  const fallbackText = buildPdfPlainTextFallback(data);
  await Share.share({
    title: `${data.title} — FarmCare`,
    message: fallbackText,
  });
  return { ok: true, mode: "mobile-share" };
}

// ============================================================================
// BUILDERS PRONTOS PARA CADA ÁREA DO APP
// ============================================================================

export function buildTextReportPdfData(params: {
  title: string;
  subtitle?: string;
  farmName?: string;
  bodyText: string;
}): PdfDocumentData {
  return {
    title: params.title,
    subtitle: params.subtitle,
    farmName: params.farmName,
    textBlocks: [
      {
        title: "Conteúdo do Relatório",
        content: params.bodyText,
        monospace: true,
      },
    ],
  };
}

export function buildMetricsPdfData(params: {
  farmName?: string;
  analytics: CreationAnalytics;
}): PdfDocumentData {
  const a = params.analytics;
  return {
    title: "Relatório de Indicadores, Gráficos & Porcentagens",
    subtitle: "Distribuição do plantel, reprodução, produção diária e saúde financeira",
    farmName: params.farmName,
    kpis: [
      { label: "Total Animais/Lotes", value: String(a.totalAnimalsAndBatches) },
      { label: "Volume de Negócios", value: fmtMoney(a.financialBreakdown.volumeNegocios) },
      { label: "Lucro Estimado", value: fmtMoney(a.financialBreakdown.lucroEstimado), sub: `Margem ${a.financialBreakdown.margemLucroPct}%` },
      { label: "Stocks Saudáveis", value: `${a.stockHealth.okPercent}%`, sub: `${a.stockHealth.lowCount} alerta(s)` },
    ],
    barsTitle: "Porcentagens de Espécies, Reprodução & Financeiro",
    bars: [
      ...a.speciesDistribution.map((s) => ({
        label: `Espécie: ${s.label}`,
        percent: s.percent,
        detail: `${s.value} animais/unidades`,
        color: s.color,
      })),
      ...a.reproductionRates.map((r) => ({
        label: r.label,
        percent: r.percent,
        detail: r.detail,
        color: r.color,
      })),
      ...(a.financialBreakdown.volumeNegocios > 0
        ? [
            {
              label: "Receita Recebida",
              percent: a.financialBreakdown.recebidoPct,
              detail: fmtMoney(a.financialBreakdown.recebido),
              color: "#1F7A47",
            },
            {
              label: "Margem de Lucro Estimada",
              percent: Math.max(0, a.financialBreakdown.margemLucroPct),
              detail: fmtMoney(a.financialBreakdown.lucroEstimado),
              color: "#0369A1",
            },
          ]
        : []),
    ],
    tables: [
      {
        title: "Produção Acumulada por Produto",
        headers: ["Produto", "Quantidade", "Participação (%)"],
        rows: a.productionDistribution.map((p) => [p.label, String(p.value), `${p.percent}%`]),
      },
    ],
  };
}

export function buildSalesPdfData(params: {
  farmName?: string;
  stats: Record<string, any>;
  orders: Array<Record<string, any>>;
  customers: Array<Record<string, any>>;
}): PdfDocumentData {
  return {
    title: "Relatório Comercial: Vendas, Encomendas & CRM",
    subtitle: "Volume de negócios, lucros estimados, pedidos e fidelidade de clientes",
    farmName: params.farmName,
    kpis: [
      { label: "Volume de Negócios", value: fmtMoney(params.stats?.volumeNegocios) },
      { label: "Lucro Estimado", value: fmtMoney(params.stats?.lucroEstimado), sub: `Margem ${params.stats?.margemLucroPct || 0}%` },
      { label: "Recebido", value: fmtMoney(params.stats?.totalRecebido) },
      { label: "A Receber", value: fmtMoney(params.stats?.totalAReceber) },
    ],
    tables: [
      {
        title: `Encomendas (${params.orders.length})`,
        headers: ["Data", "Cliente", "Produto", "Pedido", "Pagamento", "Total"],
        rows: params.orders.map((o) => {
          const it = o.itens?.[0];
          return [
            String(o.data || ""),
            String(o.clienteNome || ""),
            it ? `${it.quantidade} ${it.unidade} • ${it.produtoNome}` : "Pedido",
            String(o.statusPedido || ""),
            String(o.statusPagamento || ""),
            fmtMoney(o.valorTotal),
          ];
        }),
      },
      {
        title: `Clientes CRM (${params.customers.length})`,
        headers: ["Cliente", "Cidade", "Pedidos", "Total Gasto", "Fidelidade"],
        rows: params.customers.map((c) => [
          String(c.nome || ""),
          String(c.cidade || "—"),
          String(c.totalPedidos || 0),
          fmtMoney(c.totalGasto),
          String(c.fidelidade || "Novo"),
        ]),
      },
    ],
  };
}

export function buildEmsCardPdfData(decoded: EmsDecodedResult): PdfDocumentData {
  return {
    title: `Ficha Técnica EMS — ${decoded.code || "Felino"}`,
    subtitle: `${decoded.federation.name} (${decoded.federation.region})`,
    kpis: [
      { label: "Código EMS", value: decoded.code || "—" },
      { label: "Federação", value: decoded.federation.shortName },
      { label: "Raça", value: decoded.breed?.code || "—" },
      { label: "Olhos", value: decoded.eye?.code || "N/A" },
    ],
    tables: [
      {
        title: "Decodificação Oficial",
        headers: ["Segmento", "Código", "Descrição"],
        rows: [
          ["Raça", decoded.breed?.code || "—", decoded.breed?.name || "—"],
          ["Pelagem", decoded.coat?.code || "—", decoded.coat?.label || "Sem pelagem"],
          ["Olhos", decoded.eye?.code || "N/A", decoded.eye?.label || "Não exigido"],
        ],
      },
    ],
    footerNote:
      "Valide sempre o regulamento e a tabela EMS vigente da federação escolhida antes de exposições ou registros oficiais.",
  };
}

export function buildAnimalMedicalRecordPdfData(params: {
  farmName?: string;
  animal: Record<string, any>;
  speciesLabel: string;
}): PdfDocumentData {
  const a = params.animal || {};
  const doencas = Array.isArray(a.historicoDoencas) ? a.historicoDoencas : [];
  const meds = Array.isArray(a.historicoMedicamentos) ? a.historicoMedicamentos : [];
  const analises = Array.isArray(a.historicoAnalisesIa) ? a.historicoAnalisesIa : [];

  return {
    title: `Prontuário & Histórico de Vida — ${a.nome || "Animal"}`,
    subtitle: `${params.speciesLabel}${a.raca ? ` • ${a.raca}` : ""}${a.codigoEms ? ` • EMS ${a.codigoEms}` : ""}`,
    farmName: params.farmName,
    kpis: [
      { label: "Peso Atual", value: `${a.peso || 0} kg` },
      { label: "Doenças Registradas", value: String(doencas.length) },
      { label: "Remédios / Vacinas", value: String(meds.length) },
      { label: "Análises IA Saúde", value: String(analises.length) },
    ],
    tables: [
      {
        title: "Histórico de Doenças & Ocorrências",
        headers: ["Data", "Doença / Condição", "Gravidade", "Status", "Sintomas / Obs."],
        rows: doencas.map((d: any) => [
          String(d.dataInicio || ""),
          String(d.nome || ""),
          String(d.gravidade || ""),
          String(d.status || ""),
          String([d.sintomas, d.obs].filter(Boolean).join(" — ") || "—"),
        ]),
      },
      {
        title: "Remédios, Vacinas & Tratamentos (Quando e Por Quê)",
        headers: ["Data", "Medicamento", "Por quê (Motivo)", "Dose / Via", "Carência"],
        rows: meds.map((m: any) => [
          String(m.dataAplicacao || ""),
          String(m.remedio || ""),
          String([m.motivo, m.doencaRelacionada].filter(Boolean).join(" • ")),
          String([m.dose, m.via].filter(Boolean).join(" / ") || "—"),
          m.carenciaDias > 0 ? `${m.carenciaDias}d` : "—",
        ]),
      },
      {
        title: "Análises de Saúde por IA (Foto / Vídeo)",
        headers: ["Data", "Mídia / Área", "Urgência", "Resumo Técnico"],
        rows: analises.map((ai: any) => [
          String(ai.data || ""),
          `${ai.mediaType === "video" ? "Vídeo" : "Foto"} • ${ai.areaLabel || ""}`,
          String(ai.nivelUrgencia || ""),
          String(ai.resumoClinico || ""),
        ]),
      },
    ],
    footerNote:
      "Prontuário de acompanhamento zootécnico/clínico FarmCare. As análises por IA são apoio à triagem e não substituem avaliação presencial por Médico Veterinário (CRMV).",
  };
}
