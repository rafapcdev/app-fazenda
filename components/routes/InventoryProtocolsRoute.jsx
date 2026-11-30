import React, { useState, useMemo } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { checkNumericValues, formatDate, toIsoDate } from "../../functions/app";
import {
    ESTOQUE_CATEGORIAS,
    ESTOQUE_UNIDADES,
    PROTOCOLO_TEMPLATES,
    applyAutomaticStockDeduction,
    buildProtocolExecution,
    executeProtocolStep,
    findAnimalByHardwareTag,
    parseElectronicScalePayloadJS,
} from "../../functions/inventoryProtocols";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import { usePagination } from "../../hooks/usePagination";
import AnimatedPressable from "../ui/AnimatedPressable";
import Badge from "../ui/Badge";
import EmptyState from "../ui/EmptyState";
import PaginationFooter from "../ui/PaginationFooter";
import CustomModal from "../CustomModal";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";

export default function InventoryProtocolsRoute({
    farmId,
    farm,
    filteredAnimals,
    setFilteredAnimals,
    onFarmUpdated,
}) {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState("estoque"); // estoque | protocolos | equipamentos
    const [stockFilter, setStockFilter] = useState("todos");

    // Modais Estoque
    const [itemModalVisible, setItemModalVisible] = useState(false);
    const [itemNome, setItemNome] = useState("");
    const [itemCategoria, setItemCategoria] = useState("medicamento");
    const [itemUnidade, setItemUnidade] = useState("doses");
    const [itemQtd, setItemQtd] = useState("");
    const [itemMin, setItemMin] = useState("5");
    const [itemLote, setItemLote] = useState("");

    const [applyModalVisible, setApplyModalVisible] = useState(false);
    const [applyItem, setApplyItem] = useState(null);
    const [applyAnimalId, setApplyAnimalId] = useState(filteredAnimals[0]?.id || "");
    const [applyDose, setApplyDose] = useState("1");
    const [applyMotivo, setApplyMotivo] = useState("Aplicação sanitária / manejo");

    // Modais Protocolo
    const [startProtoModalVisible, setStartProtoModalVisible] = useState(false);
    const [selectedTemplateId, setSelectedTemplateId] = useState(PROTOCOLO_TEMPLATES[0].id);
    const [protoAnimalId, setProtoAnimalId] = useState("__todas_femeas__");
    const [protoStepItemId, setProtoStepItemId] = useState("");
    const [protoStepSemenId, setProtoStepSemenId] = useState("");

    // Equipamentos (RFID / Brinco / Balança Eletrônica)
    const [rfidInput, setRfidInput] = useState("");
    const [lastTagMatch, setLastTagMatch] = useState(null);
    const [scaleInput, setScaleInput] = useState("");
    const [lastScaleReading, setLastScaleReading] = useState(null);
    const [busy, setBusy] = useState(false);

    const estoque = Array.isArray(farm?.estoque) ? farm.estoque : [];
    const estoqueLogs = Array.isArray(farm?.estoqueLogs) ? farm.estoqueLogs : [];
    const execucoes = Array.isArray(farm?.execucoesProtocolo) ? farm.execucoesProtocolo : [];
    const femeas = useMemo(() => filteredAnimals.filter((a) => a.sexo !== "M"), [filteredAnimals]);

    const lowStockItems = useMemo(
        () =>
            estoque.filter(
                (i) => checkNumericValues(i.quantidade, true) <= checkNumericValues(i.estoqueMinimo, true)
            ),
        [estoque]
    );

    const filteredStock = useMemo(() => {
        return estoque.filter((item) => {
            if (stockFilter === "medicamento") return item.categoria === "medicamento";
            if (stockFilter === "reprodutivo") return item.categoria === "reprodutivo";
            if (stockFilter === "baixo") {
                return (
                    checkNumericValues(item.quantidade, true) <=
                    checkNumericValues(item.estoqueMinimo, true)
                );
            }
            return true;
        });
    }, [estoque, stockFilter]);

    const logsPagination = usePagination(estoqueLogs, {
        pageSize: 6,
        resetKey: String(estoqueLogs.length),
    });

    async function persistFarmPatch(patchFn) {
        if (!user) return null;
        const userDoc = doc(db, "users", user.uid);
        const snap = await getDoc(userDoc);
        const data = snap.data() || {};
        const updatedFarms = (data.fazendas || []).map((f) =>
            f.id === farmId ? patchFn(f) : f
        );
        await updateDoc(userDoc, { fazendas: updatedFarms, atualizadoEm: new Date() });
        const updated = updatedFarms.find((f) => f.id === farmId) || null;
        if (updated && onFarmUpdated) onFarmUpdated(updated);
        return updated;
    }

    async function handleAddStockItem() {
        if (!itemNome.trim()) {
            AlertMessage("Informe o nome do medicamento ou insumo reprodutivo.");
            return;
        }
        const qtd = checkNumericValues(itemQtd, true);
        if (qtd < 0) {
            AlertMessage("Informe uma quantidade válida.");
            return;
        }

        setBusy(true);
        try {
            const newItem = {
                id: v4(),
                nome: itemNome.trim(),
                categoria: itemCategoria,
                unidade: itemUnidade,
                quantidade: qtd,
                estoqueMinimo: checkNumericValues(itemMin, true) || 5,
                lote: itemLote.trim(),
                atualizadoEm: toIsoDate(new Date()),
            };

            await persistFarmPatch((f) => ({
                ...f,
                estoque: [newItem, ...(f.estoque || [])],
            }));

            setItemModalVisible(false);
            setItemNome("");
            setItemQtd("");
            setItemLote("");
        } catch (error) {
            AlertMessage(`Erro ao cadastrar item: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleReplenish(item, addQty = 10) {
        setBusy(true);
        try {
            const nextQty = Number((checkNumericValues(item.quantidade, true) + addQty).toFixed(2));
            const entryLog = {
                id: v4(),
                tipo: "ENTRADA",
                itemId: item.id,
                itemNome: item.nome,
                categoria: item.categoria,
                unidade: item.unidade,
                quantidade: addQty,
                saldoAnterior: item.quantidade,
                saldoPosterior: nextQty,
                motivo: "Reposição de estoque",
                data: toIsoDate(new Date()),
            };

            await persistFarmPatch((f) => ({
                ...f,
                estoque: (f.estoque || []).map((x) =>
                    x.id === item.id ? { ...x, quantidade: nextQty, atualizadoEm: toIsoDate(new Date()) } : x
                ),
                estoqueLogs: [entryLog, ...(f.estoqueLogs || [])],
            }));
        } catch (error) {
            AlertMessage(`Erro ao repor estoque: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleApplyMedication() {
        if (!applyItem) return;
        const animal = filteredAnimals.find((a) => a.id === applyAnimalId);
        const result = applyAutomaticStockDeduction({
            estoque,
            itemId: applyItem.id,
            quantidade: applyDose,
            motivo: applyMotivo.trim() || "Aplicação direta",
            animalId: animal?.id || "",
            animalNome: animal?.nome || "Lote geral",
        });

        if (!result.ok) {
            AlertMessage(result.error);
            return;
        }

        setBusy(true);
        try {
            await persistFarmPatch((f) => ({
                ...f,
                estoque: result.estoque,
                estoqueLogs: [result.log, ...(f.estoqueLogs || [])],
            }));
            setApplyModalVisible(false);
            if (result.lowStockWarning) {
                AlertMessage(result.lowStockWarning, "Estoque Baixo");
            }
        } catch (error) {
            AlertMessage(`Erro ao registrar saída: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    function handleDeleteStockItem(item) {
        ConfirmAction("Remover item", `Deseja remover "${item.nome}" do estoque?`, async () => {
            try {
                await persistFarmPatch((f) => ({
                    ...f,
                    estoque: (f.estoque || []).filter((x) => x.id !== item.id),
                }));
            } catch (error) {
                AlertMessage(`Erro ao remover item: ${error.message}`);
            }
        });
    }

    async function handleStartProtocol() {
        const template =
            PROTOCOLO_TEMPLATES.find((t) => t.id === selectedTemplateId) || PROTOCOLO_TEMPLATES[0];

        let targetAnimals = [];
        if (protoAnimalId === "__todas_femeas__") {
            targetAnimals = femeas;
        } else {
            const single = femeas.find((f) => f.id === protoAnimalId);
            if (single) targetAnimals = [single];
        }

        if (targetAnimals.length === 0) {
            AlertMessage("Cadastre ao menos uma fêmea (matriz) para iniciar um protocolo reprodutivo.");
            return;
        }

        // Vincula automaticamente medicamento hormonal às etapas iniciais e sêmen à etapa de IA
        const protocoloConfigurado = {
            ...template,
            etapas: template.etapas.map((etapa, idx) => {
                const isIaStep =
                    etapa.titulo.toLowerCase().includes("insemina") ||
                    etapa.titulo.toLowerCase().includes("cobertura") ||
                    etapa.titulo.toLowerCase().includes("dose");
                return {
                    ...etapa,
                    itemEstoqueId: isIaStep
                        ? protoStepSemenId || ""
                        : idx <= 1
                          ? protoStepItemId || ""
                          : "",
                };
            }),
        };

        const execution = buildProtocolExecution({
            id: v4(),
            protocolo: protocoloConfigurado,
            animalIds: targetAnimals.map((a) => a.id),
            animalNomes: targetAnimals.map((a) => a.nome),
            dataInicio: new Date(),
        });

        setBusy(true);
        try {
            await persistFarmPatch((f) => ({
                ...f,
                execucoesProtocolo: [execution, ...(f.execucoesProtocolo || [])],
            }));
            setStartProtoModalVisible(false);
        } catch (error) {
            AlertMessage(`Erro ao iniciar protocolo: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleExecuteStep(execution, etapaId) {
        const result = executeProtocolStep({
            execution,
            etapaId,
            estoque,
            data: new Date(),
        });

        if (!result.ok) {
            AlertMessage(result.error);
            return;
        }

        setBusy(true);
        try {
            await persistFarmPatch((f) => ({
                ...f,
                estoque: result.estoque,
                estoqueLogs: result.log ? [result.log, ...(f.estoqueLogs || [])] : f.estoqueLogs || [],
                execucoesProtocolo: (f.execucoesProtocolo || []).map((ex) =>
                    ex.id === execution.id ? result.execution : ex
                ),
            }));

            if (result.lowStockWarning) {
                AlertMessage(result.lowStockWarning, "Etapa concluída • Estoque Baixo");
            } else if (result.log) {
                AlertMessage(
                    `Etapa concluída com saída automática de ${result.log.quantidade} ${result.log.unidade} de "${result.log.itemNome}".`,
                    "Sucesso"
                );
            }
        } catch (error) {
            AlertMessage(`Erro ao executar etapa: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    function handleProcessRfid(rawVal) {
        const res = findAnimalByHardwareTag(filteredAnimals, rawVal);
        setLastTagMatch(res);
        setRfidInput(rawVal);
    }

    function handleProcessScale(rawVal) {
        const parsed = parseElectronicScalePayloadJS(rawVal);
        setLastScaleReading(parsed);
        setScaleInput(rawVal);
    }

    async function handleApplyScaleWeightToMatchedAnimal() {
        if (!user || !lastTagMatch?.animal || !lastScaleReading?.weightKg) {
            AlertMessage("Leia uma tag de animal cadastrado e um peso válido da balança primeiro.");
            return;
        }

        setBusy(true);
        try {
            const target = lastTagMatch.animal;
            const weight = lastScaleReading.weightKg;
            const entry = { id: v4(), data: toIsoDate(new Date()), pesoKg: weight };
            const updatedAnimal = {
                ...target,
                peso: weight,
                pesagens: [...(Array.isArray(target.pesagens) ? target.pesagens : []), entry],
            };

            const userDoc = doc(db, "users", user.uid);
            const snap = await getDoc(userDoc);
            const allAnimals = snap.data()?.animais || [];
            const updatedAll = allAnimals.map((a) => (a.id === target.id ? updatedAnimal : a));

            await updateDoc(userDoc, { animais: updatedAll, atualizadoEm: new Date() });
            setFilteredAnimals((prev) => prev.map((a) => (a.id === target.id ? updatedAnimal : a)));
            setLastTagMatch({ ...lastTagMatch, animal: updatedAnimal });
            AlertMessage(
                `Pesagem eletrônica de ${weight} kg salva em "${target.nome}"!`,
                "Balança Sincronizada"
            );
        } catch (error) {
            AlertMessage(`Erro ao gravar peso da balança: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    const medicamentos = estoque.filter((i) => i.categoria === "medicamento");
    const reprodutivos = estoque.filter((i) => i.categoria === "reprodutivo");

    return (
        <View style={{ flex: 1, backgroundColor: palette.canvas }}>
            {/* Sub-navegação limpa em 3 pílulas */}
            <View style={styles.subTabBar}>
                {[
                    { id: "estoque", label: "Estoque", icon: "medkit-outline" },
                    { id: "protocolos", label: "Protocolos", icon: "calendar-outline" },
                    { id: "equipamentos", label: "RFID / Balança", icon: "bluetooth-outline" },
                ].map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                        <AnimatedPressable
                            key={tab.id}
                            onPress={() => setActiveTab(tab.id)}
                            style={[styles.subTabPill, active && styles.subTabPillActive]}
                            scaleTo={0.96}
                            haptic
                        >
                            <Ionicons
                                name={tab.icon}
                                size={15}
                                color={active ? palette.inkInverse : palette.inkSecondary}
                            />
                            <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                                {tab.label}
                            </Text>
                        </AnimatedPressable>
                    );
                })}
            </View>

            <ScrollView
                style={appStyles.container}
                contentContainerStyle={{ paddingBottom: 48 }}
                showsVerticalScrollIndicator={false}
            >
                {/* ================== SUB-ABA 1: ESTOQUE ================== */}
                {activeTab === "estoque" ? (
                    <>
                        {lowStockItems.length > 0 ? (
                            <View style={styles.alertBanner}>
                                <Ionicons name="warning-outline" size={20} color={palette.warning} />
                                <Text style={styles.alertBannerText}>
                                    {lowStockItems.length} item(ns) com estoque baixo — recomenda-se reposição.
                                </Text>
                            </View>
                        ) : null}

                        <View style={styles.headerActionRow}>
                            <Text style={styles.sectionTitle}>Medicamentos & Reprodutivo</Text>
                            <AnimatedPressable
                                style={styles.smallPrimaryBtn}
                                onPress={() => setItemModalVisible(true)}
                                haptic
                            >
                                <Ionicons name="add" size={16} color={palette.inkInverse} />
                                <Text style={styles.smallPrimaryText}>Novo Item</Text>
                            </AnimatedPressable>
                        </View>

                        <View style={styles.chipsWrap}>
                            {[
                                { id: "todos", label: `Todos (${estoque.length})` },
                                { id: "medicamento", label: `Medicamentos (${medicamentos.length})` },
                                { id: "reprodutivo", label: `Reprodutivo (${reprodutivos.length})` },
                                { id: "baixo", label: `Baixo (${lowStockItems.length})` },
                            ].map((c) => (
                                <AnimatedPressable
                                    key={c.id}
                                    onPress={() => setStockFilter(c.id)}
                                    style={[styles.chip, stockFilter === c.id && styles.chipActive]}
                                >
                                    <Text
                                        style={[
                                            styles.chipText,
                                            stockFilter === c.id && styles.chipTextActive,
                                        ]}
                                    >
                                        {c.label}
                                    </Text>
                                </AnimatedPressable>
                            ))}
                        </View>

                        {filteredStock.length === 0 ? (
                            <EmptyState
                                icon="medkit-outline"
                                title="Estoque vazio"
                                subtitle="Cadastre vacinas, hormônios (PGF2α, eCG, Benzoato) e doses de sêmen para saída automática."
                                actionLabel="Cadastrar item"
                                onAction={() => setItemModalVisible(true)}
                            />
                        ) : (
                            filteredStock.map((item) => {
                                const isLow =
                                    checkNumericValues(item.quantidade, true) <=
                                    checkNumericValues(item.estoqueMinimo, true);
                                return (
                                    <View key={item.id} style={styles.card}>
                                        <View style={styles.cardRowBetween}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.itemTitle}>{item.nome}</Text>
                                                <Text style={styles.itemMeta}>
                                                    {item.categoria === "reprodutivo"
                                                        ? "Estoque Reprodutivo"
                                                        : "Medicamento / Hormônio"}
                                                    {item.lote ? ` • Lote ${item.lote}` : ""}
                                                </Text>
                                            </View>
                                            <Badge
                                                label={`${item.quantidade} ${item.unidade}`}
                                                variant={isLow ? "warning" : "success"}
                                            />
                                        </View>

                                        <View style={styles.itemActionsRow}>
                                            <AnimatedPressable
                                                style={styles.actionOutlineBtn}
                                                onPress={() => {
                                                    setApplyItem(item);
                                                    setApplyAnimalId(filteredAnimals[0]?.id || "");
                                                    setApplyDose("1");
                                                    setApplyModalVisible(true);
                                                }}
                                                haptic
                                            >
                                                <Ionicons
                                                    name="arrow-down-circle-outline"
                                                    size={15}
                                                    color={palette.primary}
                                                />
                                                <Text style={styles.actionOutlineText}>
                                                    Aplicar / Baixar
                                                </Text>
                                            </AnimatedPressable>

                                            <AnimatedPressable
                                                style={styles.actionOutlineBtn}
                                                onPress={() => handleReplenish(item, 10)}
                                                haptic
                                            >
                                                <Ionicons
                                                    name="add-circle-outline"
                                                    size={15}
                                                    color={palette.info}
                                                />
                                                <Text
                                                    style={[
                                                        styles.actionOutlineText,
                                                        { color: palette.info },
                                                    ]}
                                                >
                                                    +10 {item.unidade}
                                                </Text>
                                            </AnimatedPressable>

                                            <TouchableOpacity
                                                style={styles.trashBtn}
                                                onPress={() => handleDeleteStockItem(item)}
                                            >
                                                <Ionicons
                                                    name="trash-outline"
                                                    size={16}
                                                    color={palette.danger}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })
                        )}

                        {estoqueLogs.length > 0 ? (
                            <View style={styles.card}>
                                <Text style={styles.sectionTitle}>
                                    Histórico de Saídas Automáticas
                                </Text>
                                {logsPagination.visibleItems.map((log) => (
                                    <View key={log.id} style={styles.logRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.logTitle}>
                                                {log.itemNome} ({log.tipo === "ENTRADA" ? "+" : "-"}
                                                {log.quantidade} {log.unidade})
                                            </Text>
                                            <Text style={styles.logSub}>
                                                {formatDate(log.data)} • {log.motivo}
                                                {log.animalNome ? ` • ${log.animalNome}` : ""}
                                            </Text>
                                        </View>
                                        <Text style={styles.logBalance}>
                                            Saldo: {log.saldoPosterior}
                                        </Text>
                                    </View>
                                ))}
                                <PaginationFooter
                                    showingCount={logsPagination.showingCount}
                                    totalCount={logsPagination.totalCount}
                                    hasMore={logsPagination.hasMore}
                                    isLoadingMore={logsPagination.isLoadingMore}
                                    onLoadMore={logsPagination.loadMore}
                                    itemLabel="movimentos"
                                />
                            </View>
                        ) : null}
                    </>
                ) : null}

                {/* ================== SUB-ABA 2: PROTOCOLOS REPRODUTIVOS ================== */}
                {activeTab === "protocolos" ? (
                    <>
                        <View style={styles.headerActionRow}>
                            <Text style={styles.sectionTitle}>Protocolos Reprodutivos</Text>
                            <AnimatedPressable
                                style={styles.smallPrimaryBtn}
                                onPress={() => setStartProtoModalVisible(true)}
                                haptic
                            >
                                <Ionicons name="play-outline" size={16} color={palette.inkInverse} />
                                <Text style={styles.smallPrimaryText}>Novo Protocolo</Text>
                            </AnimatedPressable>
                        </View>

                        {execucoes.length === 0 ? (
                            <EmptyState
                                icon="calendar-outline"
                                title="Nenhum protocolo em execução"
                                subtitle="Inicie um protocolo IATF (D0-D8-D10), Ovinos/Caprinos ou Suínos com saída automática de medicamentos e sêmen."
                                actionLabel="Iniciar protocolo"
                                onAction={() => setStartProtoModalVisible(true)}
                            />
                        ) : (
                            execucoes.map((exec) => {
                                const doneCount = (exec.etapas || []).filter((e) => e.concluida).length;
                                const totalSteps = (exec.etapas || []).length;
                                return (
                                    <View key={exec.id} style={styles.card}>
                                        <View style={styles.cardRowBetween}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.itemTitle}>
                                                    {exec.protocoloNome}
                                                </Text>
                                                <Text style={styles.itemMeta}>
                                                    Início D0: {formatDate(exec.dataInicio)} •{" "}
                                                    {exec.quantidadeAnimais} matriz(es):{" "}
                                                    {(exec.animalNomes || []).slice(0, 3).join(", ")}
                                                    {(exec.animalNomes || []).length > 3 ? "..." : ""}
                                                </Text>
                                            </View>
                                            <Badge
                                                label={
                                                    exec.status === "concluido"
                                                        ? "Concluído"
                                                        : `${doneCount}/${totalSteps}`
                                                }
                                                variant={
                                                    exec.status === "concluido"
                                                        ? "success"
                                                        : "primary"
                                                }
                                            />
                                        </View>

                                        <View style={{ marginTop: 12, gap: 10 }}>
                                            {(exec.etapas || []).map((etapa) => {
                                                const linkedItem = estoque.find(
                                                    (x) => x.id === etapa.itemEstoqueId
                                                );
                                                return (
                                                    <View
                                                        key={etapa.id}
                                                        style={[
                                                            styles.stepCard,
                                                            etapa.concluida && styles.stepCardDone,
                                                        ]}
                                                    >
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={styles.stepTitle}>
                                                                {etapa.titulo}
                                                            </Text>
                                                            <Text style={styles.stepSub}>
                                                                Previsto: {formatDate(etapa.dataPrevista)}
                                                                {etapa.concluidaEm
                                                                    ? ` • Executado em ${formatDate(etapa.concluidaEm)}`
                                                                    : ""}
                                                            </Text>
                                                            {linkedItem ? (
                                                                <Text style={styles.stepStockHint}>
                                                                    Baixa automática:{" "}
                                                                    {Number(etapa.quantidadeDose || 1) *
                                                                        (exec.quantidadeAnimais || 1)}{" "}
                                                                    {linkedItem.unidade} de {linkedItem.nome}
                                                                </Text>
                                                            ) : null}
                                                        </View>

                                                        {etapa.concluida ? (
                                                            <Ionicons
                                                                name="checkmark-circle"
                                                                size={24}
                                                                color={palette.success}
                                                            />
                                                        ) : (
                                                            <AnimatedPressable
                                                                style={styles.execStepBtn}
                                                                disabled={busy}
                                                                onPress={() =>
                                                                    handleExecuteStep(exec, etapa.id)
                                                                }
                                                                haptic
                                                            >
                                                                <Text style={styles.execStepText}>
                                                                    Executar
                                                                </Text>
                                                            </AnimatedPressable>
                                                        )}
                                                    </View>
                                                );
                                            })}
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </>
                ) : null}

                {/* ================== SUB-ABA 3: EQUIPAMENTOS (RFID / BRINCO / BALANÇA) ================== */}
                {activeTab === "equipamentos" ? (
                    <>
                        <View style={styles.card}>
                            <View style={styles.hwHeader}>
                                <View style={styles.hwIcon}>
                                    <Ionicons name="radio-outline" size={22} color={palette.primary} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.itemTitle}>
                                        Leitor RFID & Leitor de Brincos
                                    </Text>
                                    <Text style={styles.itemMeta}>
                                        Compatível com bastões Bluetooth HID/BLE (ISO 11784/11785 15 dígitos, SISBOV e código de barras)
                                    </Text>
                                </View>
                            </View>

                            <Text style={appStyles.fieldLabel}>
                                Captura ao vivo (bipe o leitor Bluetooth ou digite a tag)
                            </Text>
                            <RenderInput
                                icon="barcode-outline"
                                placeholder="Ex: 105500000000001 ou BR-001"
                                value={rfidInput}
                                setValue={handleProcessRfid}
                                onSubmitEditing={() => handleProcessRfid(rfidInput)}
                            />

                            <AnimatedPressable
                                style={styles.simBtn}
                                onPress={() => {
                                    const sample = filteredAnimals[0];
                                    const simulatedTag =
                                        sample?.sisbov || sample?.brinco || "982000401234567";
                                    handleProcessRfid(simulatedTag);
                                }}
                                haptic
                            >
                                <Ionicons name="flash-outline" size={16} color={palette.primary} />
                                <Text style={styles.simBtnText}>Simular Leitura de Bastão RFID</Text>
                            </AnimatedPressable>

                            {lastTagMatch ? (
                                <View style={styles.hwResultBox}>
                                    <Text style={styles.hwResultLabel}>
                                        Formato detectado: {lastTagMatch.reading.format} (
                                        {lastTagMatch.reading.normalized})
                                    </Text>
                                    {lastTagMatch.animal ? (
                                        <Text style={styles.hwMatchOk}>
                                            ✓ Animal localizado: {lastTagMatch.animal.nome} •{" "}
                                            {lastTagMatch.animal.peso} kg •{" "}
                                            {lastTagMatch.animal.pasto || "Pasto Geral"}
                                        </Text>
                                    ) : (
                                        <Text style={styles.hwMatchMiss}>
                                            Tag lida, mas nenhum animal cadastrado possui este SISBOV/Brinco nesta fazenda.
                                        </Text>
                                    )}
                                </View>
                            ) : null}
                        </View>

                        <View style={styles.card}>
                            <View style={styles.hwHeader}>
                                <View style={[styles.hwIcon, { backgroundColor: palette.infoSoft }]}>
                                    <Ionicons name="scale-outline" size={22} color={palette.info} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.itemTitle}>Balança Eletrônica (Curral)</Text>
                                    <Text style={styles.itemMeta}>
                                        Reconhece frames seriais/BLE (Toledo, Coimma, Tru-Test, Beckhäuser) com status de estabilização
                                    </Text>
                                </View>
                            </View>

                            <Text style={appStyles.fieldLabel}>
                                Frame da balança (HID/BLE ou entrada direta)
                            </Text>
                            <RenderInput
                                icon="barbell-outline"
                                placeholder="Ex: ST,GS,+00485.5kg"
                                value={scaleInput}
                                setValue={handleProcessScale}
                                onSubmitEditing={() => handleProcessScale(scaleInput)}
                            />

                            <AnimatedPressable
                                style={styles.simBtn}
                                onPress={() => handleProcessScale("ST,GS,+00492.5kg")}
                                haptic
                            >
                                <Ionicons name="flash-outline" size={16} color={palette.info} />
                                <Text style={[styles.simBtnText, { color: palette.info }]}>
                                    Simular Leitura da Balança (492,5 kg)
                                </Text>
                            </AnimatedPressable>

                            {lastScaleReading?.weightKg ? (
                                <View style={styles.hwResultBox}>
                                    <View style={styles.cardRowBetween}>
                                        <Text style={styles.scaleBigWeight}>
                                            {lastScaleReading.weightKg} kg
                                        </Text>
                                        <Badge
                                            label={
                                                lastScaleReading.stable
                                                    ? "Peso Estabilizado"
                                                    : "Instável"
                                            }
                                            variant={
                                                lastScaleReading.stable ? "success" : "warning"
                                            }
                                        />
                                    </View>

                                    <CustomButton
                                        buttonText={
                                            lastTagMatch?.animal
                                                ? `Gravar ${lastScaleReading.weightKg} kg em ${lastTagMatch.animal.nome}`
                                                : "Leia uma tag RFID acima para gravar"
                                        }
                                        icon="checkmark-circle-outline"
                                        disabled={!lastTagMatch?.animal || busy}
                                        onPress={handleApplyScaleWeightToMatchedAnimal}
                                    />
                                </View>
                            ) : null}
                        </View>
                    </>
                ) : null}
            </ScrollView>

            {/* Modal: Novo Item de Estoque */}
            <CustomModal
                modalVisible={itemModalVisible}
                setModalVisible={setItemModalVisible}
                modalTitle="Novo Item no Estoque"
            >
                <Text style={appStyles.fieldLabel}>Categoria</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={itemCategoria} onValueChange={setItemCategoria}>
                        {ESTOQUE_CATEGORIAS.map((c) => (
                            <Picker.Item key={c.id} label={c.label} value={c.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Nome do medicamento / sêmen</Text>
                <RenderInput
                    icon="medkit-outline"
                    placeholder="Ex: Benzoato de Estradiol, Sêmen Nelore PO..."
                    value={itemNome}
                    setValue={setItemNome}
                />

                <Text style={appStyles.fieldLabel}>Unidade</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={itemUnidade} onValueChange={setItemUnidade}>
                        {ESTOQUE_UNIDADES.map((u) => (
                            <Picker.Item key={u.id} label={u.label} value={u.id} />
                        ))}
                    </Picker>
                </View>

                <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                        <Text style={appStyles.fieldLabel}>Saldo inicial</Text>
                        <RenderInput
                            icon="layers-outline"
                            placeholder="Ex: 50"
                            value={itemQtd}
                            setValue={setItemQtd}
                            keyboardType="decimal-pad"
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={appStyles.fieldLabel}>Alerta mínimo</Text>
                        <RenderInput
                            icon="warning-outline"
                            placeholder="5"
                            value={itemMin}
                            setValue={setItemMin}
                            keyboardType="decimal-pad"
                        />
                    </View>
                </View>

                <Text style={appStyles.fieldLabel}>Lote / Partida (opcional)</Text>
                <RenderInput
                    icon="pricetag-outline"
                    placeholder="Ex: LT-2026-09"
                    value={itemLote}
                    setValue={setItemLote}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setItemModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Salvando..." : "Cadastrar"}
                        disabled={busy}
                        onPress={handleAddStockItem}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* Modal: Aplicar / Baixar do Estoque */}
            <CustomModal
                modalVisible={applyModalVisible}
                setModalVisible={setApplyModalVisible}
                modalTitle={`Saída • ${applyItem?.nome || ""}`}
            >
                <Text style={appStyles.fieldLabel}>Animal</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={applyAnimalId} onValueChange={setApplyAnimalId}>
                        <Picker.Item label="Lote geral da fazenda" value="" />
                        {filteredAnimals.map((a) => (
                            <Picker.Item key={a.id} label={a.nome} value={a.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>
                    Quantidade ({applyItem?.unidade || "doses"})
                </Text>
                <RenderInput
                    icon="remove-circle-outline"
                    placeholder="Ex: 2"
                    value={applyDose}
                    setValue={setApplyDose}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Motivo</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Ex: Vacinação, Vermifugação, IATF..."
                    value={applyMotivo}
                    setValue={setApplyMotivo}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setApplyModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText="Confirmar saída"
                        disabled={busy}
                        onPress={handleApplyMedication}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* Modal: Iniciar Protocolo Reprodutivo */}
            <CustomModal
                modalVisible={startProtoModalVisible}
                setModalVisible={setStartProtoModalVisible}
                modalTitle="Iniciar Protocolo Reprodutivo"
            >
                <Text style={appStyles.fieldLabel}>Modelo de Protocolo</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={selectedTemplateId}
                        onValueChange={setSelectedTemplateId}
                    >
                        {PROTOCOLO_TEMPLATES.map((t) => (
                            <Picker.Item key={t.id} label={t.nome} value={t.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Aplicar em</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={protoAnimalId} onValueChange={setProtoAnimalId}>
                        <Picker.Item
                            label={`Todas as matrizes (${femeas.length} fêmeas)`}
                            value="__todas_femeas__"
                        />
                        {femeas.map((f) => (
                            <Picker.Item key={f.id} label={f.nome} value={f.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>
                    Medicamento/Hormônio para baixa automática (D0/D8 - opcional)
                </Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={protoStepItemId} onValueChange={setProtoStepItemId}>
                        <Picker.Item label="Não vincular medicamento" value="" />
                        {medicamentos.map((m) => (
                            <Picker.Item
                                key={m.id}
                                label={`${m.nome} (${m.quantidade} ${m.unidade})`}
                                value={m.id}
                            />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>
                    Sêmen / Insumo reprodutivo para baixa automática (IA - opcional)
                </Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={protoStepSemenId} onValueChange={setProtoStepSemenId}>
                        <Picker.Item label="Não vincular estoque reprodutivo" value="" />
                        {reprodutivos.map((r) => (
                            <Picker.Item
                                key={r.id}
                                label={`${r.nome} (${r.quantidade} ${r.unidade})`}
                                value={r.id}
                            />
                        ))}
                    </Picker>
                </View>

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setStartProtoModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Iniciando..." : "Iniciar D0"}
                        disabled={busy}
                        onPress={handleStartProtocol}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    subTabBar: {
        flexDirection: "row",
        gap: 8,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: 4,
    },
    subTabPill: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        paddingVertical: 9,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
    },
    subTabPillActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    subTabText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    subTabTextActive: {
        color: palette.inkInverse,
    },
    alertBanner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: palette.warningSoft,
        borderWidth: 1,
        borderColor: palette.warning,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
    },
    alertBannerText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.warning,
        flex: 1,
    },
    headerActionRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.sm,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    smallPrimaryBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: palette.primary,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radius.pill,
    },
    smallPrimaryText: {
        color: palette.inkInverse,
        fontSize: 12,
        fontWeight: "700",
    },
    chipsWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: spacing.md,
    },
    chip: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
    },
    chipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    chipText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    chipTextActive: {
        color: palette.inkInverse,
    },
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardRowBetween: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },
    itemTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    itemMeta: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    itemActionsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: spacing.md,
    },
    actionOutlineBtn: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: radius.md,
        paddingVertical: 8,
    },
    actionOutlineText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    trashBtn: {
        width: 36,
        height: 36,
        borderRadius: radius.md,
        backgroundColor: palette.dangerSoft,
        alignItems: "center",
        justifyContent: "center",
    },
    logRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
        gap: 8,
    },
    logTitle: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
    },
    logSub: {
        fontSize: 11,
        color: palette.inkMuted,
        marginTop: 2,
    },
    logBalance: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    stepCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: radius.md,
        padding: spacing.md,
    },
    stepCardDone: {
        backgroundColor: palette.successSoft,
        borderColor: "#B7E4C7",
    },
    stepTitle: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    stepSub: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    stepStockHint: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.primaryDark,
        marginTop: 4,
    },
    execStepBtn: {
        backgroundColor: palette.primary,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radius.md,
    },
    execStepText: {
        color: palette.inkInverse,
        fontSize: 12,
        fontWeight: "700",
    },
    hwHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: spacing.md,
    },
    hwIcon: {
        width: 42,
        height: 42,
        borderRadius: radius.md,
        backgroundColor: palette.primarySoft,
        alignItems: "center",
        justifyContent: "center",
    },
    simBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        paddingVertical: 10,
        marginBottom: spacing.sm,
    },
    simBtnText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    hwResultBox: {
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        gap: 8,
        marginTop: 6,
    },
    hwResultLabel: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    hwMatchOk: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.success,
    },
    hwMatchMiss: {
        fontSize: 13,
        color: palette.warning,
        fontWeight: "600",
    },
    scaleBigWeight: {
        fontSize: 26,
        fontWeight: "800",
        color: palette.ink,
    },
});
