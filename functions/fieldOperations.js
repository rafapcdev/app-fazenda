import { checkNumericValues, formatDate, transformToDate } from "./app";

export const CAUSAS_MORTE = [
    { id: "doenca", label: "Doença / Infecção" },
    { id: "parto", label: "Complicação de Parto" },
    { id: "acidente", label: "Acidente / Fratura" },
    { id: "intoxicacao", label: "Intoxicação / Planta tóxica" },
    { id: "predador", label: "Ataque de predador / Cobra" },
    { id: "desconhecida", label: "Causa desconhecida" },
];

export const TIPOS_NUTRICAO = [
    { id: "sal_mineral", label: "Sal Mineral" },
    { id: "proteinado", label: "Suplemento Proteinado" },
    { id: "racao", label: "Ração Concentrada" },
    { id: "silagem", label: "Silagem / Volumoso" },
    { id: "feno", label: "Feno / Pré-secado" },
];

/**
 * BOS — Parser de Registro por Voz em Português Natural para o Curral/Pasto.
 *
 * Exemplos entendidos pelo BOS:
 * - "Nascimento fêmea brinco 405 peso 36 kg no Pasto 01"
 * - "Morte animal Mimosa motivo doença no Pasto 03"
 * - "Nutrição 20 sacos sal mineral no Pasto 02"
 * - "Movimentar Mimosa para Confinamento A"
 * - "Pesagem brinco 001 peso 495 kg"
 */
export function parseBosVoiceCommand(rawText) {
    const text = String(rawText || "").trim();
    if (!text) {
        return { intent: "unknown", confidence: 0, raw: "", data: {}, summary: "Fale ou digite um comando." };
    }

    const lower = text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    const extractWeight = () => {
        const m = lower.match(/(?:peso|pesando|com)\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:kg|quilos?)?/i) ||
            lower.match(/([0-9]+(?:[.,][0-9]+)?)\s*(?:kg|quilos?)/i);
        return m ? checkNumericValues(m[1], true) : null;
    };

    const extractBrinco = () => {
        const m = text.match(/\b(?:brinco|n[uú]mero|n[º°]|tag)\s*[:#-]?\s*([A-Za-z0-9-]+)|#([A-Za-z0-9-]+)/i);
        return m ? (m[1] || m[2] || "").trim() : "";
    };

    const extractPasto = () => {
        const m = text.match(/(?:no|na|para\s+o|para\s+a|para|pasto|piquete|lote)\s+(pasto\s*[A-Za-z0-9\s-]+|piquete\s*[A-Za-z0-9\s-]+|confinamento\s*[A-Za-z0-9\s-]+|curral\s*[A-Za-z0-9\s-]*|lote\s*[A-Za-z0-9\s-]+)/i);
        return m ? m[1].trim() : "";
    };

    const extractSpecies = () => {
        if (/suino|porco|porca|leitao/.test(lower)) return "suino";
        if (/ovino|ovelha|cordeiro|carneiro/.test(lower)) return "ovino";
        if (/caprino|cabra|cabrito|bode/.test(lower)) return "caprino";
        if (/equino|cavalo|egua|potro/.test(lower)) return "equino";
        if (/bubalino|bufalo|bufala/.test(lower)) return "bubalino";
        return "bovino";
    };

    // 1. NASCIMENTO
    if (/nasceu|nascimento|bezerro|bezerra|cria\s+nova|pariu|leitao|cordeiro|potro/.test(lower)) {
        const sexo = /macho|bezerro|garrote|touro|potro|cordeiro|cabrito/.test(lower) && !/femea|bezerra|novilha/.test(lower)
            ? "M"
            : "F";
        const peso = extractWeight() || 35;
        const brinco = extractBrinco();
        const pasto = extractPasto() || "Pasto Maternidade";
        const especie = extractSpecies();
        const nome = brinco ? `Cria ${brinco}` : sexo === "F" ? "Nova Cria (F)" : "Nova Cria (M)";

        return {
            intent: "nascimento",
            confidence: 0.92,
            raw: text,
            data: { nome, brinco, sexo, especie, peso, pasto },
            summary: `Lançar Nascimento: ${sexo === "F" ? "Fêmea" : "Macho"} • ${peso} kg • ${pasto}${brinco ? ` • Brinco ${brinco}` : ""}`,
        };
    }

    // 2. MORTE / ÓBITO
    if (/morte|morreu|obito|perda\s+de\s+animal|baixa/.test(lower)) {
        const brinco = extractBrinco();
        const animalMatch = text.match(/(?:animal|vaca|boi|bezerro|bezerra|morte\s+d[eo]|morreu\s+[oa]?)\s+([A-Za-zÀ-ÿ0-9_-]+)/i);
        const animalRef = brinco || (animalMatch ? animalMatch[1] : "");
        const motivoMatch = text.match(/(?:motivo|causa|por)\s+([^,.]+)/i);
        const motivo = motivoMatch ? motivoMatch[1].trim() : "Causa a confirmar";
        const pasto = extractPasto();

        return {
            intent: "morte",
            confidence: 0.9,
            raw: text,
            data: { animalRef, motivo, pasto },
            summary: `Lançar Morte: ${animalRef || "Selecionar animal"} • Motivo: ${motivo}`,
        };
    }

    // 3. NUTRIÇÃO
    if (/nutricao|sal\s*mineral|racao|silagem|proteinado|suplemento|feno|cocho|trato/.test(lower)) {
        const qtyMatch = lower.match(/([0-9]+(?:[.,][0-9]+)?)\s*(kg|quilos?|sacos?|toneladas?|sc)/i);
        const quantidade = qtyMatch ? checkNumericValues(qtyMatch[1], true) : 1;
        const unidadeRaw = qtyMatch ? qtyMatch[2].toLowerCase() : "kg";
        const unidade = unidadeRaw.startsWith("s") ? "sacos" : unidadeRaw.startsWith("t") ? "ton" : "kg";

        let tipo = "sal_mineral";
        if (/proteinado/.test(lower)) tipo = "proteinado";
        else if (/racao/.test(lower)) tipo = "racao";
        else if (/silagem/.test(lower)) tipo = "silagem";
        else if (/feno/.test(lower)) tipo = "feno";

        const pasto = extractPasto() || "Pasto Geral";

        return {
            intent: "nutricao",
            confidence: 0.9,
            raw: text,
            data: { tipo, quantidade, unidade, pasto },
            summary: `Lançar Nutrição: ${quantidade} ${unidade} (${tipo.replace("_", " ")}) em ${pasto}`,
        };
    }

    // 4. MOVIMENTAÇÃO
    if (/moviment|mover|trocar|transferir|levar|passar/.test(lower)) {
        const destinoMatch = text.match(/(?:para\s+o|para\s+a|para|pro|pra)\s+([^,.]+)/i);
        const destino = destinoMatch ? destinoMatch[1].trim() : extractPasto();
        const animalMatch = text.match(/(?:movimentar|mover|transferir|levar)\s+(?:animal\s+|lote\s+)?([A-Za-zÀ-ÿ0-9_-]+)/i);
        const animalRef = extractBrinco() || (animalMatch ? animalMatch[1] : "");

        return {
            intent: "movimentacao",
            confidence: 0.88,
            raw: text,
            data: { animalRef, destino },
            summary: `Movimentar ${animalRef || "animal"} → ${destino || "destino"}`,
        };
    }

    // 5. PESAGEM
    if (/pesagem|pesar|peso/.test(lower)) {
        const peso = extractWeight();
        const animalRef = extractBrinco();
        return {
            intent: "pesagem",
            confidence: 0.85,
            raw: text,
            data: { animalRef, peso },
            summary: `Registrar Pesagem: ${animalRef || "animal"} • ${peso || "?"} kg`,
        };
    }

    return {
        intent: "observacao",
        confidence: 0.65,
        raw: text,
        data: { texto: text, pasto: extractPasto() },
        summary: `Salvar como Observação de Campo: "${text.slice(0, 60)}"`,
    };
}

/**
 * Calcula a Taxa de Lotação por Pasto / Piquete no Mapa da Fazenda:
 * - 1 UA (Unidade Animal) = 450 kg de peso vivo.
 * - Semáforo visual:
 *   - 'ideal': <= 1.5 UA/ha
 *   - 'atencao': > 1.5 e <= 2.5 UA/ha
 *   - 'critico': > 2.5 UA/ha
 */
export function calculatePaddockStockingMap({ animals = [], paddocks = [], farmAreaHa = 0 }) {
    const activeAnimals = animals.filter((a) => a.status !== "obito");
    const byPasto = {};

    // Seed com pastos cadastrados manualmente
    for (const p of Array.isArray(paddocks) ? paddocks : []) {
        const key = (p.nome || "").trim();
        if (!key) continue;
        byPasto[key] = {
            id: p.id || key,
            nome: key,
            areaHa: checkNumericValues(p.areaHa, true),
            forrageira: p.forrageira || "Braquiária",
            animals: [],
        };
    }

    // Agrupa animais ativos por pasto
    for (const a of activeAnimals) {
        const pName = (a.pasto || "Pasto Geral").trim() || "Pasto Geral";
        if (!byPasto[pName]) {
            byPasto[pName] = {
                id: pName,
                nome: pName,
                areaHa: 0,
                forrageira: "Pastagem",
                animals: [],
            };
        }
        byPasto[pName].animals.push(a);
    }

    const entries = Object.values(byPasto);
    const totalPastos = entries.length || 1;
    const fallbackAreaPerPasto =
        checkNumericValues(farmAreaHa, true) > 0
            ? checkNumericValues(farmAreaHa, true) / totalPastos
            : 25;

    return entries
        .map((p) => {
            const cabecas = p.animals.length;
            const pesoTotalKg = p.animals.reduce((sum, a) => sum + checkNumericValues(a.peso, true), 0);
            const totalUA = pesoTotalKg / 450;
            const effectiveArea = p.areaHa > 0 ? p.areaHa : fallbackAreaPerPasto;
            const uaPorHa = effectiveArea > 0 ? totalUA / effectiveArea : 0;
            const cabecasPorHa = effectiveArea > 0 ? cabecas / effectiveArea : 0;

            let statusLotacao = "vazio";
            if (cabecas > 0) {
                if (uaPorHa <= 1.5) statusLotacao = "ideal";
                else if (uaPorHa <= 2.5) statusLotacao = "atencao";
                else statusLotacao = "critico";
            }

            return {
                ...p,
                areaEstimadaHa: Number(effectiveArea.toFixed(1)),
                cabecas,
                pesoTotalKg: Number(pesoTotalKg.toFixed(1)),
                totalUA: Number(totalUA.toFixed(2)),
                uaPorHa: Number(uaPorHa.toFixed(2)),
                cabecasPorHa: Number(cabecasPorHa.toFixed(2)),
                statusLotacao,
            };
        })
        .sort((a, b) => b.cabecas - a.cabecas);
}

/**
 * Monta série cronológica de evolução de peso de um animal para consulta e gráfico `LineChart`.
 */
export function buildAnimalWeightEvolution(animal) {
    if (!animal) {
        return { labels: [], weights: [], entries: [], totalGainKg: 0 };
    }

    const rawList = Array.isArray(animal.pesagens) ? [...animal.pesagens] : [];

    // Inclui peso ao nascer se existir e ainda não constar na série
    const pesoNasc = checkNumericValues(animal.pesoNascimento, true);
    if (pesoNasc > 0 && animal.dataNacimento) {
        const hasBirth = rawList.some((p) => p.data === animal.dataNacimento);
        if (!hasBirth) {
            rawList.push({ id: "birth", data: animal.dataNacimento, pesoKg: pesoNasc, label: "Nasc." });
        }
    }

    // Garante o peso atual se a lista estiver vazia
    const pesoAtual = checkNumericValues(animal.peso, true);
    if (rawList.length === 0 && pesoAtual > 0) {
        rawList.push({ id: "current", data: new Date().toISOString().slice(0, 10), pesoKg: pesoAtual });
    }

    const entries = rawList
        .map((p) => ({
            id: p.id || String(p.data),
            data: p.data,
            dateObj: transformToDate(p.data),
            pesoKg: checkNumericValues(p.pesoKg ?? p.peso, true),
        }))
        .filter((p) => p.pesoKg > 0)
        .sort((a, b) => (a.dateObj?.getTime() || 0) - (b.dateObj?.getTime() || 0));

    const recent = entries.slice(-6); // Mantém o gráfico legível em telas móveis
    const labels = recent.map((e) => {
        const formatted = formatDate(e.data);
        return formatted ? formatted.slice(0, 5) : "—";
    });
    const weights = recent.map((e) => e.pesoKg);

    const totalGainKg =
        entries.length >= 2
            ? Number((entries[entries.length - 1].pesoKg - entries[0].pesoKg).toFixed(1))
            : 0;

    return { labels, weights, entries, totalGainKg };
}
