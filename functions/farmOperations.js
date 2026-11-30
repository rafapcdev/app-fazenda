import { toIsoDate, getSpeciesInfo } from "./app";

export const PRODUCTION_TYPES = [
    {
        id: "ovos",
        label: "Ovos",
        defaultUnit: "unid.",
        icon: "egg-outline",
        accentBg: "#FEF3DC",
        accentColor: "#B45309",
    },
    {
        id: "leite",
        label: "Leite",
        defaultUnit: "L",
        icon: "water-outline",
        accentBg: "#E0F2FE",
        accentColor: "#0369A1",
    },
    {
        id: "mel",
        label: "Mel",
        defaultUnit: "kg",
        icon: "sunny-outline",
        accentBg: "#FEF9C3",
        accentColor: "#A16207",
    },
    {
        id: "ninhadas",
        label: "Ninhadas",
        defaultUnit: "filhotes",
        icon: "paw-outline",
        accentBg: "#FCE7F3",
        accentColor: "#BE185D",
    },
    {
        id: "queijo",
        label: "Queijo / Derivados",
        defaultUnit: "kg",
        icon: "nutrition-outline",
        accentBg: "#ECFDF5",
        accentColor: "#047857",
    },
    {
        id: "outro",
        label: "Lã / Outros",
        defaultUnit: "kg",
        icon: "cube-outline",
        accentBg: "#EEF2EC",
        accentColor: "#374151",
    },
];

export const FARM_STOCK_CATEGORIES = [
    { id: "alimentos", label: "Alimentos & Rações", icon: "nutrition-outline" },
    { id: "embalagens", label: "Embalagens & Potes", icon: "cube-outline" },
    { id: "produtos", label: "Produtos p/ Venda", icon: "pricetag-outline" },
    { id: "insumos", label: "Insumos & Cuidados", icon: "medkit-outline" },
];

export const ORDER_STATUSES = [
    { id: "pendente", label: "Nova", color: "#B45309", bg: "#FEF3DC" },
    { id: "em_preparacao", label: "Em preparo", color: "#0369A1", bg: "#E0F2FE" },
    { id: "entregue", label: "Entregue", color: "#15803D", bg: "#DCFCE7" },
    { id: "cancelada", label: "Cancelada", color: "#B91C1C", bg: "#FEE2E2" },
];

export const PAYMENT_STATUSES = [
    { id: "pendente", label: "A pagar", color: "#B45309", bg: "#FEF3DC" },
    { id: "parcial", label: "Parcial", color: "#0369A1", bg: "#E0F2FE" },
    { id: "pago", label: "Pago", color: "#15803D", bg: "#DCFCE7" },
];

function toNum(v, fallback = 0) {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    const parsed = parseFloat(String(v ?? "").replace(",", "."));
    return Number.isFinite(parsed) ? parsed : fallback;
}

function makeId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getProductionTypeInfo(typeId) {
    return PRODUCTION_TYPES.find((p) => p.id === typeId) || PRODUCTION_TYPES[0];
}

export function getOrderStatusInfo(statusId) {
    return ORDER_STATUSES.find((s) => s.id === statusId) || ORDER_STATUSES[0];
}

export function getPaymentStatusInfo(statusId) {
    return PAYMENT_STATUSES.find((s) => s.id === statusId) || PAYMENT_STATUSES[0];
}

// ============================================================================
// 1. GESTÃO DA CRIAÇÃO POR LOTE
// ============================================================================

export function createBatchRecord({
    nome,
    especie = "ave",
    raca = "",
    quantidade = 1,
    unidade,
    local = "Setor Principal",
    obs = "",
    dataInicio,
}) {
    const qty = Math.max(0, Math.round(toNum(quantidade, 0)));
    const defaultUnit =
        especie === "abelha"
            ? "colmeias"
            : especie === "ave" || especie === "pato"
              ? "aves"
              : "animais";

    return {
        id: makeId("lote"),
        nome: String(nome || "").trim(),
        especie,
        raca: String(raca || "").trim(),
        quantidade: qty,
        unidade: String(unidade || defaultUnit).trim(),
        local: String(local || "Setor Principal").trim(),
        status: "ativo",
        dataInicio: toIsoDate(dataInicio || new Date()),
        obs: String(obs || "").trim(),
    };
}

export function summarizeBatches(lotes = []) {
    const ativos = (lotes || []).filter((l) => l.status !== "encerrado");
    const totalUnidades = ativos.reduce((acc, l) => acc + toNum(l.quantidade, 0), 0);
    const totalColmeias = ativos
        .filter((l) => l.especie === "abelha")
        .reduce((acc, l) => acc + toNum(l.quantidade, 0), 0);

    const porEspecie = ativos.reduce((acc, l) => {
        const label = getSpeciesInfo(l.especie).label;
        acc[label] = (acc[label] || 0) + toNum(l.quantidade, 0);
        return acc;
    }, {});

    return {
        totalLotesAtivos: ativos.length,
        totalUnidades,
        totalColmeias,
        porEspecie,
    };
}

// ============================================================================
// 2. ACOMPANHAMENTO DA PRODUÇÃO DIÁRIA (OVOS, LEITE, MEL, NINHADAS...)
// ============================================================================

export function createProductionRecord({
    tipo = "ovos",
    quantidade,
    unidade,
    loteNome = "",
    data,
    valorUnitarioEstimado = 0,
    obs = "",
}) {
    const typeInfo = getProductionTypeInfo(tipo);
    const qty = Math.max(0, toNum(quantidade, 0));
    const unitVal = Math.max(0, toNum(valorUnitarioEstimado, 0));

    return {
        id: makeId("prod"),
        tipo: typeInfo.id,
        quantidade: qty,
        unidade: String(unidade || typeInfo.defaultUnit).trim(),
        loteNome: String(loteNome || "").trim(),
        data: toIsoDate(data || new Date()),
        valorUnitarioEstimado: unitVal,
        valorEstimadoTotal: Number((qty * unitVal).toFixed(2)),
        obs: String(obs || "").trim(),
    };
}

export function summarizeProduction(registros = [], referenceDate = new Date()) {
    const todayIso = toIsoDate(referenceDate);
    const refTime = new Date(todayIso + "T12:00:00").getTime();
    const dayMs = 86400000;

    const totalsByType = {};
    let valorEstimado30d = 0;
    let registrosHoje = 0;

    for (const r of registros || []) {
        const qty = toNum(r.quantidade, 0);
        const typeKey = r.tipo || "outro";
        const unit = r.unidade || getProductionTypeInfo(typeKey).defaultUnit;

        if (!totalsByType[typeKey]) {
            totalsByType[typeKey] = {
                tipo: typeKey,
                label: getProductionTypeInfo(typeKey).label,
                unidade: unit,
                hoje: 0,
                ultimos7d: 0,
                ultimos30d: 0,
                total: 0,
            };
        }

        totalsByType[typeKey].total += qty;

        const rTime = r.data ? new Date(`${String(r.data).slice(0, 10)}T12:00:00`).getTime() : refTime;
        const diffDays = Math.floor((refTime - rTime) / dayMs);

        if (r.data === todayIso) {
            totalsByType[typeKey].hoje += qty;
            registrosHoje += 1;
        }
        if (diffDays >= 0 && diffDays < 7) {
            totalsByType[typeKey].ultimos7d += qty;
        }
        if (diffDays >= 0 && diffDays < 30) {
            totalsByType[typeKey].ultimos30d += qty;
            valorEstimado30d += toNum(r.valorEstimadoTotal, qty * toNum(r.valorUnitarioEstimado, 0));
        }
    }

    return {
        registrosHoje,
        totalRegistros: (registros || []).length,
        valorEstimado30d: Number(valorEstimado30d.toFixed(2)),
        porTipo: Object.values(totalsByType),
    };
}

// ============================================================================
// 3. GESTÃO DE STOCKS (ALIMENTOS, EMBALAGENS, PRODUTOS) + ALERTAS DE LIMIAR
// ============================================================================

export function createFarmStockItem({
    nome,
    categoria = "alimentos",
    quantidade = 0,
    estoqueMinimo = 5,
    unidade = "unid.",
    custoUnitario = 0,
}) {
    return {
        id: makeId("stk"),
        nome: String(nome || "").trim(),
        categoria,
        quantidade: Math.max(0, toNum(quantidade, 0)),
        estoqueMinimo: Math.max(0, toNum(estoqueMinimo, 0)),
        unidade: String(unidade || "unid.").trim(),
        custoUnitario: Math.max(0, toNum(custoUnitario, 0)),
        atualizadoEm: toIsoDate(new Date()),
    };
}

export function adjustFarmStock(stockList = [], itemId, delta) {
    const diff = toNum(delta, 0);
    return (stockList || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextQty = Math.max(0, Number((toNum(item.quantidade, 0) + diff).toFixed(2)));
        return {
            ...item,
            quantidade: nextQty,
            atualizadoEm: toIsoDate(new Date()),
        };
    });
}

export function getLowStockAlerts(stockList = []) {
    return (stockList || [])
        .filter((item) => toNum(item.quantidade, 0) <= toNum(item.estoqueMinimo, 0))
        .map((item) => ({
            ...item,
            severidade: toNum(item.quantidade, 0) <= 0 ? "esgotado" : "baixo",
        }));
}

// ============================================================================
// 4. MINI-CRM DE CLIENTES
// ============================================================================

export function createCustomerRecord({
    nome,
    telefone = "",
    email = "",
    cidade = "",
    preferencias = "",
}) {
    return {
        id: makeId("cli"),
        nome: String(nome || "").trim(),
        telefone: String(telefone || "").trim(),
        email: String(email || "").trim(),
        cidade: String(cidade || "").trim(),
        preferencias: String(preferencias || "").trim(),
        criadoEm: toIsoDate(new Date()),
    };
}

export function enrichCustomersWithOrders(clientes = [], encomendas = []) {
    return (clientes || []).map((cli) => {
        const orders = (encomendas || []).filter(
            (o) =>
                o.statusPedido !== "cancelada" &&
                (o.clienteId === cli.id ||
                    (cli.nome &&
                        o.clienteNome &&
                        o.clienteNome.trim().toLowerCase() === cli.nome.trim().toLowerCase()))
        );
        const totalGasto = orders.reduce((acc, o) => acc + toNum(o.valorTotal, 0), 0);
        const totalPedidos = orders.length;
        const ultimaCompra = orders
            .map((o) => o.data || "")
            .filter(Boolean)
            .sort()
            .reverse()[0] || "";

        let fidelidade = "Novo";
        if (totalPedidos >= 3 || totalGasto >= 500) {
            fidelidade = "VIP";
        } else if (totalPedidos >= 2) {
            fidelidade = "Recorrente";
        }

        return {
            ...cli,
            totalPedidos,
            totalGasto: Number(totalGasto.toFixed(2)),
            ultimaCompra,
            fidelidade,
        };
    });
}

// ============================================================================
// 5. GESTÃO DE VENDAS / ENCOMENDAS & ESTATÍSTICAS FINANCEIRAS
// ============================================================================

export function createOrderRecord({
    clienteId = "",
    clienteNome,
    clienteTelefone = "",
    produtoNome,
    quantidade = 1,
    unidade = "unid.",
    precoUnitario = 0,
    statusPedido = "pendente",
    statusPagamento = "pendente",
    canal = "app",
    data,
    obs = "",
}) {
    const qty = Math.max(0.01, toNum(quantidade, 1));
    const unitPrice = Math.max(0, toNum(precoUnitario, 0));
    const total = Number((qty * unitPrice).toFixed(2));

    return {
        id: makeId("enc"),
        clienteId,
        clienteNome: String(clienteNome || "Cliente avulso").trim(),
        clienteTelefone: String(clienteTelefone || "").trim(),
        itens: [
            {
                produtoNome: String(produtoNome || "Produto da exploração").trim(),
                quantidade: qty,
                unidade: String(unidade || "unid.").trim(),
                precoUnitario: unitPrice,
                subtotal: total,
            },
        ],
        valorTotal: total,
        statusPedido,
        statusPagamento,
        canal,
        data: toIsoDate(data || new Date()),
        obs: String(obs || "").trim(),
    };
}

export function calculateCommercialStats({
    encomendas = [],
    custos = [],
    producao = [],
    clientes = [],
    estoque = [],
}) {
    const validOrders = (encomendas || []).filter((o) => o.statusPedido !== "cancelada");
    const volumeNegocios = validOrders.reduce((acc, o) => acc + toNum(o.valorTotal, 0), 0);
    const totalRecebido = validOrders
        .filter((o) => o.statusPagamento === "pago")
        .reduce((acc, o) => acc + toNum(o.valorTotal, 0), 0);
    const totalAReceber = Math.max(0, volumeNegocios - totalRecebido);

    const custosOperacionais = (custos || []).reduce((acc, c) => acc + toNum(c.valor, 0), 0);
    const valorEstoqueAtual = (estoque || []).reduce(
        (acc, item) => acc + toNum(item.quantidade, 0) * toNum(item.custoUnitario, 0),
        0
    );

    const lucroEstimado = volumeNegocios - custosOperacionais;
    const margemLucroPct =
        volumeNegocios > 0 ? Number(((lucroEstimado / volumeNegocios) * 100).toFixed(1)) : 0;

    const ticketMedio =
        validOrders.length > 0 ? Number((volumeNegocios / validOrders.length).toFixed(2)) : 0;

    const encomendasAbertas = validOrders.filter(
        (o) => o.statusPedido === "pendente" || o.statusPedido === "em_preparacao"
    ).length;
    const encomendasEntregues = validOrders.filter((o) => o.statusPedido === "entregue").length;

    const prodSummary = summarizeProduction(producao);
    const alertasEstoque = getLowStockAlerts(estoque);

    return {
        volumeNegocios: Number(volumeNegocios.toFixed(2)),
        totalRecebido: Number(totalRecebido.toFixed(2)),
        totalAReceber: Number(totalAReceber.toFixed(2)),
        custosOperacionais: Number(custosOperacionais.toFixed(2)),
        valorEstoqueAtual: Number(valorEstoqueAtual.toFixed(2)),
        lucroEstimado: Number(lucroEstimado.toFixed(2)),
        margemLucroPct,
        ticketMedio,
        totalEncomendas: validOrders.length,
        encomendasAbertas,
        encomendasEntregues,
        totalClientes: (clientes || []).length,
        alertasEstoqueCount: alertasEstoque.length,
        producaoResumo: prodSummary,
    };
}

// ============================================================================
// 6. LOJA ONLINE PÚBLICA AUTOMÁTICA COM QR CODE (LGPD-SAFE)
// ============================================================================

export function buildPublicStorePayload({ farm, ownerId, lojaConfig }) {
    const cfg = lojaConfig || farm?.lojaOnline || {};
    const produtos = Array.isArray(cfg.produtos)
        ? cfg.produtos
              .filter((p) => p && p.nome)
              .map((p) => ({
                  id: String(p.id || makeId("item")),
                  nome: String(p.nome).trim(),
                  categoria: String(p.categoria || "producao"),
                  emsCode: String(p.emsCode || "").trim(),
                  preco: Math.max(0, toNum(p.preco, 0)),
                  unidade: String(p.unidade || "unid.").trim(),
                  disponivel: p.disponivel !== false,
                  descricao: String(p.descricao || "").trim(),
              }))
        : [];

    return {
        id: String(farm?.id || ""),
        ownerId: String(ownerId || ""),
        nome: String(cfg.nomeLoja || farm?.nome || "Loja da Exploração").trim(),
        tipoCriadouro: String(farm?.tipoCriadouro || "fazenda"),
        descricao: String(
            cfg.descricao ||
                "Produtos frescos direto do criador: ovos, mel, leite, queijos e animais selecionados."
        ).trim(),
        cidade: String(cfg.cidade || farm?.endereco || "").trim(),
        whatsapp: String(cfg.whatsapp || farm?.telefone || "").trim(),
        ativa: cfg.ativa !== false,
        produtos,
        atualizadoEm: new Date().toISOString(),
    };
}

export function buildStoreUrl(farmId, baseUrlOverride) {
    const cleanId = encodeURIComponent(String(farmId || "").trim());
    if (baseUrlOverride) {
        return `${String(baseUrlOverride).replace(/\/+$/, "")}/loja/${cleanId}`;
    }
    if (typeof window !== "undefined" && window.location && window.location.origin) {
        return `${window.location.origin}/loja/${cleanId}`;
    }
    const envBase =
        (typeof process !== "undefined" &&
            process.env &&
            process.env.EXPO_PUBLIC_STORE_BASE_URL) ||
        "https://farmcare.app";
    return `${String(envBase).replace(/\/+$/, "")}/loja/${cleanId}`;
}

export function buildWhatsAppOrderMessage({ storeName, customerName, cartItems = [] }) {
    const lines = [];
    lines.push(`Olá! Gostaria de fazer uma encomenda na *${storeName || "sua loja"}*:`);
    lines.push("");

    let total = 0;
    for (const item of cartItems) {
        const qty = toNum(item.quantidade, 1);
        const price = toNum(item.preco, 0);
        const sub = qty * price;
        total += sub;
        lines.push(
            `• ${qty}x ${item.nome} (${item.unidade || "unid."}) — R$ ${sub.toFixed(2).replace(".", ",")}`
        );
    }

    lines.push("");
    lines.push(`*Total estimado:* R$ ${total.toFixed(2).replace(".", ",")}`);
    if (customerName && customerName.trim()) {
        lines.push(`*Cliente:* ${customerName.trim()}`);
    }
    return lines.join("\n");
}
