import {
    checkNumericValues,
    formatDate,
    getSpeciesInfo,
    transformToDate,
    calculateReproductiveMetrics,
} from "./app";

export const FASES_LIST = [
    { id: "cria", label: "Cria" },
    { id: "recria", label: "Recria" },
    { id: "engorda", label: "Engorda" },
    { id: "reproducao", label: "Reprodução" },
];

export const CUSTO_CATEGORIAS = [
    { id: "nutricao", label: "Nutrição / Suplemento" },
    { id: "sanidade", label: "Sanidade / Vacinas" },
    { id: "pastagem", label: "Pastagem / Manejo" },
    { id: "mao_de_obra", label: "Mão de obra" },
    { id: "reproducao", label: "Reprodução / Sêmen" },
    { id: "outros", label: "Outros custos" },
];

export const FASE_LABELS = {
    cria: "Cria",
    recria: "Recria",
    engorda: "Engorda",
    reproducao: "Reprodução",
};

export function getFaseLabel(fase) {
    return FASE_LABELS[fase] || "Cria";
}

export function formatCurrencyBRL(value) {
    const num = Number.isFinite(Number(value)) ? Number(value) : 0;
    const fixed = num.toFixed(2);
    const [intPart, decPart] = fixed.split(".");
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `R$ ${formattedInt},${decPart}`;
}

export function formatDecimalBR(value, decimals = 2) {
    const num = Number.isFinite(Number(value)) ? Number(value) : 0;
    return num.toFixed(decimals).replace(".", ",");
}

/**
 * Calcula o Ganho Médio Diário (GMD em kg/dia) de um animal com base no histórico de pesagens.
 * Caso tenha 2+ pesagens em datas distintas, usa (último peso - primeiro peso) / dias.
 */
export function calculateAnimalGMD(animal) {
    const pesagens = Array.isArray(animal?.pesagens) ? animal.pesagens : [];
    const valid = pesagens
        .map((p) => ({
            date: transformToDate(p.data),
            peso: checkNumericValues(p.pesoKg ?? p.peso, true),
        }))
        .filter((p) => p.date && p.peso > 0)
        .sort((a, b) => a.date.getTime() - b.date.getTime());

    if (valid.length >= 2) {
        const first = valid[0];
        const last = valid[valid.length - 1];
        const diffDays = (last.date.getTime() - first.date.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 0) {
            return (last.peso - first.peso) / diffDays;
        }
    }

    // Fallback: usa peso ao nascer + peso atual se disponíveis
    const pesoAtual = checkNumericValues(animal?.peso, true);
    const pesoNasc = checkNumericValues(animal?.pesoNascimento, true);
    const dtNasc = transformToDate(animal?.dataNacimento || animal?.dataNascimento);
    if (pesoAtual > 0 && pesoNasc > 0 && dtNasc) {
        const diffDays = (Date.now() - dtNasc.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays >= 7) {
            return (pesoAtual - pesoNasc) / diffDays;
        }
    }

    return null;
}

/**
 * Converte peso vivo (kg) em arrobas (@), considerando rendimento de carcaça (padrão 50%).
 * 1 arroba (@) = 15 kg de carcaça.
 */
export function weightToArrobas(pesoVivoKg, rendimentoCarcacaPct = 50) {
    const peso = checkNumericValues(pesoVivoKg, true);
    const rend = Math.min(Math.max(checkNumericValues(rendimentoCarcacaPct, true) || 50, 30), 75);
    return (peso * (rend / 100)) / 15;
}

/**
 * Indicadores de desenvolvimento da fase de CRIA.
 */
export function calculateCriaIndicators(animals = []) {
    const criaAnimals = animals.filter((a) => (a.fase || "cria") === "cria");
    const femeas = animals.filter((a) => a.sexo !== "M");

    const comPesoNasc = criaAnimals.filter((a) => checkNumericValues(a.pesoNascimento, true) > 0);
    const pesoMedioNascimento =
        comPesoNasc.length > 0
            ? comPesoNasc.reduce((s, a) => s + checkNumericValues(a.pesoNascimento, true), 0) /
              comPesoNasc.length
            : 0;

    const desmamados = criaAnimals.filter(
        (a) => a.desmamado || checkNumericValues(a.pesoDesmama, true) > 0
    );
    const comPesoDesmama = desmamados.filter((a) => checkNumericValues(a.pesoDesmama, true) > 0);
    const pesoMedioDesmama =
        comPesoDesmama.length > 0
            ? comPesoDesmama.reduce((s, a) => s + checkNumericValues(a.pesoDesmama, true), 0) /
              comPesoDesmama.length
            : 0;

    const taxaDesmama =
        criaAnimals.length > 0 ? (desmamados.length / criaAnimals.length) * 100 : 0;

    const relacaoCriaMatriz =
        femeas.length > 0 ? (criaAnimals.length / femeas.length) * 100 : 0;

    return {
        totalCria: criaAnimals.length,
        totalDesmamados: desmamados.length,
        pesoMedioNascimento,
        pesoMedioDesmama,
        taxaDesmama,
        relacaoCriaMatriz,
    };
}

/**
 * Indicadores de desempenho da RECRIA e ENGORDA.
 */
export function calculateRecriaEngordaIndicators(
    animals = [],
    rendimentoCarcacaPct = 50,
    pesoAlvoAbateKg = 510
) {
    const recria = animals.filter((a) => a.fase === "recria");
    const engorda = animals.filter((a) => a.fase === "engorda");
    const grupo = [...recria, ...engorda];

    const avgWeight = (list) =>
        list.length > 0
            ? list.reduce((s, a) => s + checkNumericValues(a.peso, true), 0) / list.length
            : 0;

    const gmds = grupo.map(calculateAnimalGMD).filter((v) => v !== null && Number.isFinite(v));
    const gmdMedioKgDia =
        gmds.length > 0 ? gmds.reduce((s, v) => s + v, 0) / gmds.length : 0;

    const arrobasRecriaEngorda = grupo.reduce(
        (s, a) => s + weightToArrobas(a.peso, rendimentoCarcacaPct),
        0
    );

    const prontosParaAbate = engorda.filter(
        (a) => checkNumericValues(a.peso, true) >= pesoAlvoAbateKg
    ).length;

    const ganhoArrobasMesPorCabeca =
        gmdMedioKgDia > 0
            ? weightToArrobas(gmdMedioKgDia * 30, rendimentoCarcacaPct)
            : 0;

    return {
        totalRecria: recria.length,
        totalEngorda: engorda.length,
        pesoMedioRecriaKg: avgWeight(recria),
        pesoMedioEngordaKg: avgWeight(engorda),
        gmdMedioKgDia,
        animaisComGmd: gmds.length,
        arrobasRecriaEngorda,
        prontosParaAbate,
        ganhoArrobasMesPorCabeca,
    };
}

/**
 * Mapa Gerencial e Indicadores Pecuários Financeiros (@, valor do rebanho, custos, @/ha/ano).
 */
export function calculateManagerialMap({
    animals = [],
    precoArroba = 320,
    rendimentoCarcacaPct = 50,
    areaHa = 0,
    custos = [],
} = {}) {
    const totalAnimais = animals.length;
    const preco = Math.max(checkNumericValues(precoArroba, true), 0);
    const rend = Math.min(Math.max(checkNumericValues(rendimentoCarcacaPct, true) || 50, 30), 75);
    const area = Math.max(checkNumericValues(areaHa, true), 0);

    const pesoVivoTotalKg = animals.reduce((sum, a) => sum + checkNumericValues(a.peso, true), 0);
    const totalArrobas = weightToArrobas(pesoVivoTotalKg, rend);
    const valorTotalRebanho = totalArrobas * preco;
    const valorMedioPorAnimal = totalAnimais > 0 ? valorTotalRebanho / totalAnimais : 0;

    const custoOperacionalTotal = (Array.isArray(custos) ? custos : []).reduce(
        (sum, c) => sum + checkNumericValues(c.valor, true),
        0
    );
    const custoUnitarioPorAnimal = totalAnimais > 0 ? custoOperacionalTotal / totalAnimais : 0;
    const custoPorArroba = totalArrobas > 0 ? custoOperacionalTotal / totalArrobas : 0;
    const produtividadeArrobaHaAno = area > 0 ? totalArrobas / area : 0;
    const lotacaoCabecasHa = area > 0 ? totalAnimais / area : 0;
    const margemBrutaEstimada = valorTotalRebanho - custoOperacionalTotal;

    const custosPorCategoria = (Array.isArray(custos) ? custos : []).reduce((acc, c) => {
        const cat = c.categoria || "outros";
        acc[cat] = (acc[cat] || 0) + checkNumericValues(c.valor, true);
        return acc;
    }, {});

    return {
        totalAnimais,
        precoArroba: preco,
        rendimentoCarcacaPct: rend,
        areaHa: area,
        pesoVivoTotalKg,
        totalArrobas,
        valorTotalRebanho,
        valorMedioPorAnimal,
        custoOperacionalTotal,
        custoUnitarioPorAnimal,
        custoPorArroba,
        produtividadeArrobaHaAno,
        lotacaoCabecasHa,
        margemBrutaEstimada,
        custosPorCategoria,
    };
}

/**
 * Relatório detalhado de Reprodução: taxas, partos previstos (30/60/90d) e ranking por reprodutor.
 */
export function calculateReproductionReport(animals = [], referenceDate = new Date()) {
    const base = calculateReproductiveMetrics(animals);
    const refTime = referenceDate.getTime();
    const dayMs = 1000 * 60 * 60 * 24;

    let partos30d = 0;
    let partos60d = 0;
    let partos90d = 0;
    let totalCoberturas = 0;
    let totalPositivas = 0;
    let totalNegativas = 0;
    let totalPendentes = 0;

    const sireMap = {};

    for (const animal of animals) {
        const list = Array.isArray(animal.inseminacao) ? animal.inseminacao : [];
        for (const ins of list) {
            totalCoberturas += 1;
            const res = ins.resultado || "pendente";
            if (res === "positiva") totalPositivas += 1;
            else if (res === "negativa") totalNegativas += 1;
            else totalPendentes += 1;

            const rep = (ins.reprodutorUsado || ins.touroUsadoInseminacao || "Não informado").trim();
            if (!sireMap[rep]) {
                sireMap[rep] = { reprodutor: rep, total: 0, positivas: 0, negativas: 0, pendentes: 0 };
            }
            sireMap[rep].total += 1;
            if (res === "positiva") sireMap[rep].positivas += 1;
            else if (res === "negativa") sireMap[rep].negativas += 1;
            else sireMap[rep].pendentes += 1;

            const birthDate = transformToDate(ins.dataPrevisaoParto);
            if (birthDate && res !== "negativa") {
                const diffDays = (birthDate.getTime() - refTime) / dayMs;
                if (diffDays >= 0 && diffDays <= 30) partos30d += 1;
                if (diffDays >= 0 && diffDays <= 60) partos60d += 1;
                if (diffDays >= 0 && diffDays <= 90) partos90d += 1;
            }
        }
    }

    const desempenhoReprodutores = Object.values(sireMap)
        .map((entry) => ({
            ...entry,
            taxaSucesso: entry.total > 0 ? (entry.positivas / entry.total) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total);

    return {
        ...base,
        totalCoberturas,
        totalPositivas,
        totalNegativas,
        totalPendentes,
        partos30d,
        partos60d,
        partos90d,
        desempenhoReprodutores,
    };
}

function escapeCsvCell(val) {
    const str = String(val ?? "");
    if (str.includes(";") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

/**
 * Emissão de Anexos SISBOV (Anexo VII Inventário, Anexo VIII Nascimentos/ID, Anexo IX Movimentações).
 */
export function generateSisbovAnexo({
    anexoType = "anexo_vii",
    farm = {},
    animals = [],
    movimentacoes = [],
    format = "texto",
} = {}) {
    const emitidoEm = formatDate(new Date());
    const farmName = farm?.nome || "Propriedade";
    const owner = farm?.proprietario || "Não informado";
    const endereco = farm?.endereco || "Não informado";

    if (anexoType === "anexo_ix") {
        const headers = [
            "Data",
            "SISBOV/Brinco",
            "Animal",
            "Origem",
            "Destino",
            "Motivo",
        ];
        const rows = movimentacoes.map((m) => [
            formatDate(m.data) || m.data || "",
            m.animalSisbov || m.animalBrinco || "-",
            m.animalNome || "-",
            m.origem || "-",
            m.destino || "-",
            m.motivo || "-",
        ]);

        if (format === "csv") {
            return [
                headers.join(";"),
                ...rows.map((r) => r.map(escapeCsvCell).join(";")),
            ].join("\n");
        }

        const lines = [
            `=== ANEXO IX SISBOV — REGISTRO DE MOVIMENTAÇÕES ===`,
            `Propriedade: ${farmName}`,
            `Proprietário: ${owner} | Local: ${endereco}`,
            `Data de emissão: ${emitidoEm} | Total de movimentações: ${rows.length}`,
            `----------------------------------------------------`,
            ...rows.map(
                (r, idx) =>
                    `${idx + 1}. [${r[0]}] ${r[2]} (${r[1]}) | ${r[3]} -> ${r[4]} | Motivo: ${r[5]}`
            ),
        ];
        return lines.join("\n");
    }

    const isAnexoVIII = anexoType === "anexo_viii";
    const targetAnimals = isAnexoVIII
        ? animals.filter((a) => (a.fase || "cria") === "cria" || a.dataNacimento)
        : animals;

    const headers = [
        "Codigo_SISBOV",
        "Brinco_Manejo",
        "Nome",
        "Especie",
        "Sexo",
        "Raca",
        "Fase",
        "Data_Nascimento",
        "Peso_kg",
        "Pasto_Lote",
    ];

    const rows = targetAnimals.map((a) => [
        a.sisbov || "SEM_SISBOV",
        a.brinco || "-",
        a.nome || "-",
        getSpeciesInfo(a.especie).label,
        a.sexo === "M" ? "M" : "F",
        a.raca || "-",
        getFaseLabel(a.fase),
        formatDate(a.dataNacimento) || "-",
        checkNumericValues(a.peso, true),
        a.pasto || "Geral",
    ]);

    if (format === "csv") {
        return [
            headers.join(";"),
            ...rows.map((r) => r.map(escapeCsvCell).join(";")),
        ].join("\n");
    }

    const title = isAnexoVIII
        ? "ANEXO VIII SISBOV — COMUNICADO DE NASCIMENTO E IDENTIFICAÇÃO"
        : "ANEXO VII SISBOV — INVENTÁRIO COMPLETO DO REBANHO";

    const comSisbov = targetAnimals.filter((a) => a.sisbov && a.sisbov.trim() !== "").length;

    const lines = [
        `=== ${title} ===`,
        `Propriedade: ${farmName}`,
        `Proprietário: ${owner} | Endereço: ${endereco}`,
        `Emissão: ${emitidoEm}`,
        `Total listado: ${targetAnimals.length} | Com código SISBOV: ${comSisbov}`,
        `----------------------------------------------------`,
        ...rows.map(
            (r, idx) =>
                `${idx + 1}. SISBOV: ${r[0]} | Brinco: ${r[1]} | ${r[2]} (${r[3]}, ${r[4]}, ${r[5]}) | Fase: ${r[6]} | Nasc.: ${r[7]} | ${r[8]} kg | Local: ${r[9]}`
        ),
    ];

    return lines.join("\n");
}

/**
 * Construtor de Relatório Operacional Customizável ("do seu jeito").
 */
export function buildCustomOperationalReport({
    farm = {},
    animals = [],
    movimentacoes = [],
    custos = [],
    sections = {
        plantel: true,
        cria: true,
        recriaEngorda: true,
        reproducao: true,
        mapaGerencial: true,
        movimentacoes: false,
    },
    filterFase = "todas",
    filterEspecie = "todas",
    format = "texto",
} = {}) {
    const filtered = animals.filter((a) => {
        if (filterFase !== "todas" && (a.fase || "cria") !== filterFase) return false;
        if (filterEspecie !== "todas" && (a.especie || "bovino") !== filterEspecie) return false;
        return true;
    });

    if (format === "csv") {
        return generateSisbovAnexo({
            anexoType: "anexo_vii",
            farm,
            animals: filtered,
            movimentacoes,
            format: "csv",
        });
    }

    const cria = calculateCriaIndicators(filtered);
    const recriaEngorda = calculateRecriaEngordaIndicators(
        filtered,
        farm?.rendimentoCarcacaPct ?? 50
    );
    const repro = calculateReproductionReport(filtered);
    const gerencial = calculateManagerialMap({
        animals: filtered,
        precoArroba: farm?.precoArroba ?? 320,
        rendimentoCarcacaPct: farm?.rendimentoCarcacaPct ?? 50,
        areaHa: farm?.areaHa ?? 0,
        custos,
    });

    const out = [
        `📊 RELATÓRIO OPERACIONAL — ${farm?.nome || "FAZENDA"}`,
        `Emitido em: ${formatDate(new Date())}`,
        `Filtros: Fase=${filterFase} | Espécie=${filterEspecie} | Animais=${filtered.length}`,
        ``,
    ];

    if (sections.plantel) {
        out.push(
            `[1. RESUMO DO PLANTEL]`,
            `- Total de animais: ${repro.total} (${repro.totalFemeas} fêmeas • ${repro.totalMachos} machos)`,
            `- Peso vivo médio: ${formatDecimalBR(repro.mediaPeso, 1)} kg`,
            `- Espécies: ${
                Object.entries(repro.porEspecie)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(", ") || "Nenhuma"
            }`,
            ``
        );
    }

    if (sections.cria) {
        out.push(
            `[2. FASE DE CRIA]`,
            `- Animais em cria: ${cria.totalCria} (Desmamados: ${cria.totalDesmamados})`,
            `- Taxa de desmama: ${formatDecimalBR(cria.taxaDesmama, 1)}%`,
            `- Peso médio ao nascer: ${formatDecimalBR(cria.pesoMedioNascimento, 1)} kg`,
            `- Peso médio à desmama: ${formatDecimalBR(cria.pesoMedioDesmama, 1)} kg`,
            ``
        );
    }

    if (sections.recriaEngorda) {
        out.push(
            `[3. RECRIA E ENGORDA]`,
            `- Recria: ${recriaEngorda.totalRecria} cab. (média ${formatDecimalBR(recriaEngorda.pesoMedioRecriaKg, 1)} kg)`,
            `- Engorda: ${recriaEngorda.totalEngorda} cab. (média ${formatDecimalBR(recriaEngorda.pesoMedioEngordaKg, 1)} kg)`,
            `- GMD médio: ${formatDecimalBR(recriaEngorda.gmdMedioKgDia, 3)} kg/dia`,
            `- Estoque em @ (Recria+Engorda): ${formatDecimalBR(recriaEngorda.arrobasRecriaEngorda, 1)} @`,
            `- Prontos para abate: ${recriaEngorda.prontosParaAbate}`,
            ``
        );
    }

    if (sections.reproducao) {
        out.push(
            `[4. ANÁLISE REPRODUTIVA]`,
            `- Taxa de detecção de cio: ${formatDecimalBR(repro.taxaDeteccaoCio, 1)}%`,
            `- Taxa de serviço: ${formatDecimalBR(repro.taxaServico, 1)}%`,
            `- Taxa de concepção: ${formatDecimalBR(repro.taxaConcepcao, 1)}%`,
            `- Taxa de prenhez: ${formatDecimalBR(repro.taxaPrenhez, 1)}%`,
            `- Partos previstos: ${repro.partos30d} (30d) | ${repro.partos60d} (60d) | ${repro.partos90d} (90d)`,
            ``
        );
    }

    if (sections.mapaGerencial) {
        out.push(
            `[5. MAPA GERENCIAL E CUSTOS]`,
            `- Cotação da @: ${formatCurrencyBRL(gerencial.precoArroba)} (Rendimento ${gerencial.rendimentoCarcacaPct}%)`,
            `- Estoque total do rebanho: ${formatDecimalBR(gerencial.totalArrobas, 1)} @`,
            `- Valor estimado do rebanho: ${formatCurrencyBRL(gerencial.valorTotalRebanho)}`,
            `- Valor médio por animal: ${formatCurrencyBRL(gerencial.valorMedioPorAnimal)}`,
            `- Custo operacional total: ${formatCurrencyBRL(gerencial.custoOperacionalTotal)}`,
            `- Custo unitário por animal: ${formatCurrencyBRL(gerencial.custoUnitarioPorAnimal)}`,
            `- Produtividade: ${formatDecimalBR(gerencial.produtividadeArrobaHaAno, 2)} @/ha/ano (Área: ${gerencial.areaHa} ha)`,
            ``
        );
    }

    if (sections.movimentacoes) {
        out.push(
            `[6. MOVIMENTAÇÕES INTERNAS (${movimentacoes.length})]`,
            ...(movimentacoes.length > 0
                ? movimentacoes
                      .slice(0, 20)
                      .map(
                          (m) =>
                              `- [${formatDate(m.data)}] ${m.animalNome}: ${m.origem} -> ${m.destino} (${m.motivo || "Manejo"})`
                      )
                : ["- Nenhuma movimentação registrada"]),
            ``
        );
    }

    return out.join("\n").trim();
}
