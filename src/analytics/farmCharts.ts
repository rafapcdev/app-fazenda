import { getSpeciesInfo } from "../domain/species";

export interface ChartSlice {
  id: string;
  label: string;
  value: number;
  percent: number;
  color: string;
}

export interface CreationAnalytics {
  totalAnimalsAndBatches: number;
  speciesDistribution: ChartSlice[];
  sexDistribution: ChartSlice[];
  phaseDistribution: ChartSlice[];
  reproductionRates: Array<{
    id: string;
    label: string;
    percent: number;
    detail: string;
    color: string;
  }>;
  productionDistribution: ChartSlice[];
  financialBreakdown: {
    volumeNegocios: number;
    recebido: number;
    aReceber: number;
    custos: number;
    lucroEstimado: number;
    recebidoPct: number;
    aReceberPct: number;
    margemLucroPct: number;
  };
  stockHealth: {
    totalItems: number;
    okCount: number;
    lowCount: number;
    okPercent: number;
    lowPercent: number;
  };
}

const CHART_COLORS = [
  "#1F5E3B", // Verde Floresta
  "#0369A1", // Azul Petróleo
  "#D97706", // Âmbar
  "#7E22CE", // Roxo
  "#BE185D", // Magenta
  "#047857", // Esmeralda
  "#2563EB", // Azul Royal
  "#B45309", // Terracota
  "#475569", // Ardósia
];

function pct(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const parsed = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Calcula todos os gráficos e porcentagens da criação (individual + lotes + produção + vendas + stocks).
 */
export function buildCreationAnalytics(params: {
  animals?: Array<Record<string, any>>;
  farms?: Array<Record<string, any>>;
  farm?: Record<string, any> | null;
}): CreationAnalytics {
  const activeAnimals = (params.animals || []).filter((a) => a.status !== "obito");
  const farmsList = params.farm ? [params.farm] : params.farms || [];

  // 1. Espécies (animais individuais + lotes ativos)
  const speciesCounts = new Map<string, number>();
  for (const a of activeAnimals) {
    const sp = a.especie || "bovino";
    speciesCounts.set(sp, (speciesCounts.get(sp) || 0) + 1);
  }

  let batchTotalUnits = 0;
  for (const f of farmsList) {
    for (const l of f.lotesAnimais || []) {
      if (l.status === "encerrado") continue;
      const qty = Math.max(0, toNum(l.quantidade, 0));
      batchTotalUnits += qty;
      const sp = l.especie || "ave";
      speciesCounts.set(sp, (speciesCounts.get(sp) || 0) + qty);
    }
  }

  const totalAnimalsAndBatches = activeAnimals.length + batchTotalUnits;

  const speciesDistribution: ChartSlice[] = Array.from(speciesCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([spId, count], idx) => ({
      id: spId,
      label: getSpeciesInfo(spId).label.split(" ")[0],
      value: count,
      percent: pct(count, totalAnimalsAndBatches),
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));

  // 2. Sexo (animais individuais)
  const femeas = activeAnimals.filter((a) => a.sexo !== "M").length;
  const machos = activeAnimals.length - femeas;
  const sexDistribution: ChartSlice[] =
    activeAnimals.length > 0
      ? [
          {
            id: "F",
            label: "Fêmeas",
            value: femeas,
            percent: pct(femeas, activeAnimals.length),
            color: "#1F5E3B",
          },
          {
            id: "M",
            label: "Machos",
            value: machos,
            percent: pct(machos, activeAnimals.length),
            color: "#0369A1",
          },
        ]
      : [];

  // 3. Fases Produtivas (Cria / Recria / Engorda / Reprodução)
  const phaseMap: Record<string, { label: string; color: string; count: number }> = {
    cria: { label: "Cria", color: "#1F5E3B", count: 0 },
    recria: { label: "Recria", color: "#0369A1", count: 0 },
    engorda: { label: "Engorda", color: "#D97706", count: 0 },
    reproducao: { label: "Reprodução", color: "#7E22CE", count: 0 },
  };
  for (const a of activeAnimals) {
    const key = a.fase && phaseMap[a.fase] ? a.fase : "cria";
    phaseMap[key].count += 1;
  }
  const phaseDistribution: ChartSlice[] = Object.entries(phaseMap)
    .filter(([, info]) => info.count > 0)
    .map(([id, info]) => ({
      id,
      label: info.label,
      value: info.count,
      percent: pct(info.count, activeAnimals.length),
      color: info.color,
    }));

  // 4. Porcentagens Reprodutivas
  const prenhas = activeAnimals.filter((a) => a.sexo !== "M" && a.prenha).length;
  const emCio = activeAnimals.filter((a) => a.sexo !== "M" && a.cio).length;
  const allInsem = activeAnimals.flatMap((a) =>
    Array.isArray(a.inseminacao) ? a.inseminacao : []
  );
  const insemPositivas = allInsem.filter((i) => i.resultado === "positiva").length;
  const desmamados = activeAnimals.filter((a) => a.desmamado).length;

  const reproductionRates = [
    {
      id: "prenhez",
      label: "Taxa de Prenhez (Fêmeas)",
      percent: pct(prenhas, femeas),
      detail: `${prenhas} de ${femeas} fêmeas`,
      color: "#1F7A47",
    },
    {
      id: "cio",
      label: "Detecção de Cio",
      percent: pct(emCio, femeas),
      detail: `${emCio} de ${femeas} fêmeas`,
      color: "#D97706",
    },
    {
      id: "concepcao",
      label: "Taxa de Concepção (Insem.)",
      percent: pct(insemPositivas, allInsem.length),
      detail: `${insemPositivas} de ${allInsem.length} coberturas`,
      color: "#0369A1",
    },
    {
      id: "desmama",
      label: "Plantel Desmamado",
      percent: pct(desmamados, activeAnimals.length),
      detail: `${desmamados} de ${activeAnimals.length} animais`,
      color: "#7E22CE",
    },
  ];

  // 5. Produção por tipo (ovos, leite, mel, ninhadas...)
  const prodTotals = new Map<string, number>();
  for (const f of farmsList) {
    for (const r of f.producaoDiaria || []) {
      const t = r.tipo || "outro";
      prodTotals.set(t, (prodTotals.get(t) || 0) + Math.max(0, toNum(r.quantidade, 0)));
    }
  }
  const prodGrandTotal = Array.from(prodTotals.values()).reduce((a, b) => a + b, 0);
  const prodLabels: Record<string, string> = {
    ovos: "Ovos",
    leite: "Leite",
    mel: "Mel",
    ninhadas: "Ninhadas",
    queijo: "Queijo",
    outro: "Outros",
  };
  const productionDistribution: ChartSlice[] = Array.from(prodTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id, value], idx) => ({
      id,
      label: prodLabels[id] || id,
      value: Number(value.toFixed(1)),
      percent: pct(value, prodGrandTotal),
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));

  // 6. Financeiro (Vendas & Margem %)
  let volumeNegocios = 0;
  let recebido = 0;
  let custos = 0;
  let totalStockItems = 0;
  let lowStockCount = 0;

  for (const f of farmsList) {
    for (const o of f.encomendas || []) {
      if (o.statusPedido === "cancelada") continue;
      const v = toNum(o.valorTotal, 0);
      volumeNegocios += v;
      if (o.statusPagamento === "pago") recebido += v;
    }
    for (const c of f.custos || []) {
      custos += toNum(c.valor, 0);
    }
    for (const st of f.stocksExploracao || []) {
      totalStockItems += 1;
      if (toNum(st.quantidade, 0) <= toNum(st.estoqueMinimo, 0)) {
        lowStockCount += 1;
      }
    }
  }

  const aReceber = Math.max(0, volumeNegocios - recebido);
  const lucroEstimado = volumeNegocios - custos;

  return {
    totalAnimalsAndBatches,
    speciesDistribution,
    sexDistribution,
    phaseDistribution,
    reproductionRates,
    productionDistribution,
    financialBreakdown: {
      volumeNegocios: Number(volumeNegocios.toFixed(2)),
      recebido: Number(recebido.toFixed(2)),
      aReceber: Number(aReceber.toFixed(2)),
      custos: Number(custos.toFixed(2)),
      lucroEstimado: Number(lucroEstimado.toFixed(2)),
      recebidoPct: pct(recebido, volumeNegocios),
      aReceberPct: pct(aReceber, volumeNegocios),
      margemLucroPct:
        volumeNegocios > 0 ? Number(((lucroEstimado / volumeNegocios) * 100).toFixed(1)) : 0,
    },
    stockHealth: {
      totalItems: totalStockItems,
      okCount: totalStockItems - lowStockCount,
      lowCount: lowStockCount,
      okPercent: pct(totalStockItems - lowStockCount, totalStockItems),
      lowPercent: pct(lowStockCount, totalStockItems),
    },
  };
}
