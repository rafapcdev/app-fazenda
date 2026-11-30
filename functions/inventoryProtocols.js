import { checkNumericValues, toIsoDate, transformToDate } from "./app";

export const ESTOQUE_CATEGORIAS = [
    { id: "medicamento", label: "Medicamento / Hormônio / Vacina" },
    { id: "reprodutivo", label: "Estoque Reprodutivo (Sêmen / Implante)" },
];

export const ESTOQUE_UNIDADES = [
    { id: "doses", label: "Doses" },
    { id: "mL", label: "mL" },
    { id: "unidades", label: "Unidades" },
    { id: "frascos", label: "Frascos" },
];

/**
 * Templates prontos de protocolos reprodutivos multi-espécies para facilitar o início no curral.
 */
export const PROTOCOLO_TEMPLATES = [
    {
        id: "tpl-iatf-bovino",
        nome: "IATF Bovinos (3 Manejos • D0-D8-D10)",
        especie: "bovino",
        descricao: "Protocolo padrão de IATF com implante P4, Benzoato, PGF2α, eCG e IA em tempo fixo.",
        etapas: [
            {
                id: "e1",
                diaOffset: 0,
                titulo: "D0 — Implante P4 + Benzoato",
                descricao: "Inserção de dispositivo intravaginal de progesterona + 2 mL de Benzoato de Estradiol.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
            {
                id: "e2",
                diaOffset: 8,
                titulo: "D8 — Retirada P4 + PGF2α + eCG",
                descricao: "Retirar implante e aplicar Prostaglandina + eCG + Cipionato de Estradiol.",
                itemEstoqueId: "",
                quantidadeDose: 2,
            },
            {
                id: "e3",
                diaOffset: 10,
                titulo: "D10 — Inseminação Artificial (IATF)",
                descricao: "Inseminação em tempo fixo (48h após D8) utilizando 1 dose de sêmen por matriz.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
            {
                id: "e4",
                diaOffset: 40,
                titulo: "D40 — Diagnóstico de Gestação (DG)",
                descricao: "Ultrassonografia ou toque retal para confirmação de prenhez.",
                itemEstoqueId: "",
                quantidadeDose: 0,
            },
        ],
    },
    {
        id: "tpl-ovino-caprino",
        nome: "Sincronização Ovinos / Caprinos (D0-D6-D8)",
        especie: "ovino",
        descricao: "Protocolo curto com esponja intravaginal + eCG + cobertura/IA.",
        etapas: [
            {
                id: "o1",
                diaOffset: 0,
                titulo: "D0 — Inserção de Esponja P4",
                descricao: "Colocação da esponja vaginal impregnada com progestágeno.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
            {
                id: "o2",
                diaOffset: 6,
                titulo: "D6 — Retirada + eCG + PGF2α",
                descricao: "Retirada da esponja e aplicação hormonal para indução do cio.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
            {
                id: "o3",
                diaOffset: 8,
                titulo: "D8 — Cobertura / Inseminação",
                descricao: "Monta controlada ou IA 48h após a retirada da esponja.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
        ],
    },
    {
        id: "tpl-suino-cobertura",
        nome: "Manejo Reprodutivo Suínos (D0-D1-D21)",
        especie: "suino",
        descricao: "Detecção de cio, inseminação dupla (D0/D1) e checagem de retorno ao cio (D21).",
        etapas: [
            {
                id: "s1",
                diaOffset: 0,
                titulo: "D0 — 1ª Dose de Inseminação",
                descricao: "Aplicação da primeira dose de sêmen após confirmação do reflexo de tolerância.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
            {
                id: "s2",
                diaOffset: 1,
                titulo: "D1 — 2ª Dose de Reforço (24h)",
                descricao: "Aplicação da segunda dose de sêmen.",
                itemEstoqueId: "",
                quantidadeDose: 1,
            },
            {
                id: "s3",
                diaOffset: 21,
                titulo: "D21 — Verificação de Retorno ao Cio",
                descricao: "Checagem de não retorno com cachaço rufião.",
                itemEstoqueId: "",
                quantidadeDose: 0,
            },
        ],
    },
];

/**
 * Executa a SAÍDA AUTOMÁTICA de um item do estoque (medicamento ou insumo reprodutivo).
 * Retorna o novo array de estoque, o registro de movimentação (log), e sinaliza estoque baixo.
 */
export function applyAutomaticStockDeduction({
    estoque = [],
    itemId,
    quantidade,
    motivo = "Saída automática",
    animalId = "",
    animalNome = "",
    protocoloNome = "",
    data = new Date(),
}) {
    const qty = checkNumericValues(quantidade, true);
    if (!itemId || qty <= 0) {
        return {
            ok: false,
            error: "Item de estoque ou quantidade inválida para baixa automática.",
            estoque,
            log: null,
            lowStockWarning: null,
        };
    }

    const target = estoque.find((item) => item.id === itemId);
    if (!target) {
        return {
            ok: false,
            error: "Item não encontrado no estoque da fazenda.",
            estoque,
            log: null,
            lowStockWarning: null,
        };
    }

    const saldoAnterior = checkNumericValues(target.quantidade, true);
    if (saldoAnterior < qty) {
        return {
            ok: false,
            error: `Estoque insuficiente de "${target.nome}". Disponível: ${saldoAnterior} ${target.unidade || "un."} • Necessário: ${qty}.`,
            estoque,
            log: null,
            lowStockWarning: null,
        };
    }

    const novoSaldo = Number((saldoAnterior - qty).toFixed(2));
    const estoqueMinimo = checkNumericValues(target.estoqueMinimo, true);
    const updatedEstoque = estoque.map((item) =>
        item.id === itemId
            ? {
                  ...item,
                  quantidade: novoSaldo,
                  atualizadoEm: toIsoDate(data),
              }
            : item
    );

    const log = {
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tipo: "SAIDA_AUTOMATICA",
        itemId: target.id,
        itemNome: target.nome,
        categoria: target.categoria || "medicamento",
        unidade: target.unidade || "doses",
        quantidade: qty,
        saldoAnterior,
        saldoPosterior: novoSaldo,
        animalId,
        animalNome,
        protocoloNome,
        motivo,
        data: toIsoDate(data),
    };

    const lowStockWarning =
        novoSaldo <= estoqueMinimo
            ? `Atenção: "${target.nome}" atingiu estoque baixo (${novoSaldo} ${target.unidade || "un."}).`
            : null;

    return {
        ok: true,
        error: null,
        estoque: updatedEstoque,
        log,
        lowStockWarning,
    };
}

/**
 * Cria uma execução agendada de protocolo reprodutivo a partir de uma Data Base (D0),
 * calculando automaticamente a data real de cada etapa (D0, D8, D10, D40...).
 */
export function buildProtocolExecution({
    id,
    protocolo,
    animalIds = [],
    animalNomes = [],
    dataInicio,
}) {
    const baseDate = transformToDate(dataInicio) || new Date();
    const etapasAgendadas = (protocolo.etapas || []).map((etapa) => {
        const dt = new Date(baseDate.getTime());
        dt.setDate(dt.getDate() + Number(etapa.diaOffset || 0));
        return {
            ...etapa,
            dataPrevista: toIsoDate(dt),
            concluida: false,
            concluidaEm: null,
        };
    });

    return {
        id: id || `exec-${Date.now()}`,
        protocoloId: protocolo.id,
        protocoloNome: protocolo.nome,
        especie: protocolo.especie || "bovino",
        animalIds,
        animalNomes,
        quantidadeAnimais: Math.max(animalIds.length, 1),
        dataInicio: toIsoDate(baseDate),
        status: "em_andamento",
        etapas: etapasAgendadas,
    };
}

/**
 * Executa uma etapa específica de um protocolo reprodutivo:
 * - Marca a etapa como concluída
 * - Se houver insumo vinculado (`itemEstoqueId` + `quantidadeDose > 0`), realiza a SAÍDA AUTOMÁTICA
 *   multiplicando `quantidadeDose * quantidadeAnimais`
 * - Atualiza o status do protocolo para `concluido` quando todas as etapas forem finalizadas
 */
export function executeProtocolStep({
    execution,
    etapaId,
    estoque = [],
    data = new Date(),
}) {
    const etapa = (execution.etapas || []).find((e) => e.id === etapaId);
    if (!etapa) {
        return { ok: false, error: "Etapa não encontrada.", execution, estoque, log: null, lowStockWarning: null };
    }
    if (etapa.concluida) {
        return { ok: false, error: "Esta etapa já foi executada.", execution, estoque, log: null, lowStockWarning: null };
    }

    let nextEstoque = estoque;
    let stockLog = null;
    let lowStockWarning = null;

    const dosePorAnimal = checkNumericValues(etapa.quantidadeDose, true);
    const totalDose = Number((dosePorAnimal * Math.max(execution.quantidadeAnimais || 1, 1)).toFixed(2));

    if (etapa.itemEstoqueId && totalDose > 0) {
        const deduction = applyAutomaticStockDeduction({
            estoque,
            itemId: etapa.itemEstoqueId,
            quantidade: totalDose,
            motivo: `Protocolo: ${execution.protocoloNome} (${etapa.titulo})`,
            animalId: (execution.animalIds || []).join(","),
            animalNome: (execution.animalNomes || []).join(", "),
            protocoloNome: execution.protocoloNome,
            data,
        });

        if (!deduction.ok) {
            return {
                ok: false,
                error: deduction.error,
                execution,
                estoque,
                log: null,
                lowStockWarning: null,
            };
        }

        nextEstoque = deduction.estoque;
        stockLog = deduction.log;
        lowStockWarning = deduction.lowStockWarning;
    }

    const updatedEtapas = (execution.etapas || []).map((e) =>
        e.id === etapaId ? { ...e, concluida: true, concluidaEm: toIsoDate(data) } : e
    );
    const allDone = updatedEtapas.every((e) => e.concluida);

    const updatedExecution = {
        ...execution,
        etapas: updatedEtapas,
        status: allDone ? "concluido" : "em_andamento",
    };

    return {
        ok: true,
        error: null,
        execution: updatedExecution,
        estoque: nextEstoque,
        log: stockLog,
        lowStockWarning,
    };
}

/**
 * Re-exporta utilitários de hardware em JS para uso direto pelas telas `.jsx`.
 */
export function parseRfidTagJS(rawInput) {
    const raw = String(rawInput || "").trim();
    if (!raw) {
        return { raw: "", normalized: "", format: "UNKNOWN", countryCode: null, animalCode: "" };
    }
    const cleaned = raw.replace(/^(RFID|EID|TAG|SISBOV)\s*[:=#-]?\s*/i, "").trim();
    const digitsOnly = cleaned.replace(/\D+/g, "");

    if (digitsOnly.length === 15) {
        const countryCode = digitsOnly.slice(0, 3);
        const isSisbovBr = countryCode === "105" || countryCode === "076";
        return {
            raw,
            normalized: digitsOnly,
            format: isSisbovBr ? "SISBOV_15" : "ISO_11784_RFID",
            countryCode,
            animalCode: digitsOnly.slice(3),
        };
    }

    const visual = cleaned.replace(/^#/, "").trim().toUpperCase();
    return {
        raw,
        normalized: visual,
        format: visual.length > 0 ? "VISUAL_BRINCO" : "UNKNOWN",
        countryCode: null,
        animalCode: visual,
    };
}

export function parseElectronicScalePayloadJS(rawInput) {
    const raw = String(rawInput || "").trim();
    if (!raw) return { raw: "", weightKg: null, stable: false, unit: "kg" };

    const upper = raw.toUpperCase();
    const isUnstable = upper.startsWith("US") || upper.includes("UNSTABLE") || upper.includes("INST");
    const isExplicitStable = upper.startsWith("ST") || upper.includes("STABLE") || upper.includes("OK");
    const unit = upper.includes("LB") ? "lb" : "kg";

    const match = raw.replace(",", ".").match(/[+-]?\d+(\.\d+)?/);
    if (!match) return { raw, weightKg: null, stable: false, unit };

    const val = parseFloat(match[0]);
    if (!Number.isFinite(val) || val <= 0) return { raw, weightKg: null, stable: false, unit };

    const weightKg = unit === "lb" ? Number((val * 0.453592).toFixed(2)) : val;
    return { raw, weightKg, stable: isExplicitStable || !isUnstable, unit };
}

export function findAnimalByHardwareTag(animals = [], rawTag) {
    const reading = parseRfidTagJS(rawTag);
    if (!reading.normalized) return { reading, animal: null };

    const target = reading.normalized.toUpperCase();
    const targetDigits = target.replace(/\D+/g, "");

    const animal =
        animals.find((a) => {
            const sisbov = String(a.sisbov || "").replace(/\D+/g, "");
            const brinco = String(a.brinco || "").trim().toUpperCase();
            if (sisbov && targetDigits && (sisbov === targetDigits || sisbov.endsWith(reading.animalCode))) {
                return true;
            }
            if (brinco && (brinco === target || brinco === reading.animalCode)) {
                return true;
            }
            return false;
        }) || null;

    return { reading, animal };
}
