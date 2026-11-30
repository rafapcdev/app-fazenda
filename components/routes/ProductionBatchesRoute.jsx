import React, { useMemo, useState } from "react";
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import CustomModal from "../CustomModal";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";
import AnimatedPressable from "../ui/AnimatedPressable";
import EmptyState from "../ui/EmptyState";
import Badge from "../ui/Badge";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import {
    getSpeciesInfo,
    formatDate,
    resolveFarmCriadouroInfo,
    getAllowedSpeciesForFarm,
} from "../../functions/app";
import {
    PRODUCTION_TYPES,
    FARM_STOCK_CATEGORIES,
    getProductionTypeInfo,
    createBatchRecord,
    summarizeBatches,
    createProductionRecord,
    summarizeProduction,
    createFarmStockItem,
    adjustFarmStock,
    getLowStockAlerts,
} from "../../functions/farmOperations";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";

const SUB_TABS = [
    { id: "producao", label: "Produção", icon: "egg-outline" },
    { id: "lotes", label: "Lotes", icon: "layers-outline" },
    { id: "stocks", label: "Stocks", icon: "cube-outline" },
];

export default function ProductionBatchesRoute({ farmId, farm, onFarmUpdated }) {
    const { user } = useAuth();
    const criadouroInfo = useMemo(() => resolveFarmCriadouroInfo(farm), [farm]);
    const allowedProductionTypes = useMemo(
        () =>
            PRODUCTION_TYPES.filter((pt) =>
                criadouroInfo.allowedProductionTypes.includes(pt.id)
            ),
        [criadouroInfo]
    );
    const allowedSpecies = useMemo(() => getAllowedSpeciesForFarm(farm), [farm]);
    const firstProdType = allowedProductionTypes[0] || PRODUCTION_TYPES[0];

    const [subTab, setSubTab] = useState("producao");
    const [saving, setSaving] = useState(false);

    // Modal Produção Diária
    const [prodModal, setProdModal] = useState(false);
    const [prodTipo, setProdTipo] = useState(firstProdType.id);
    const [prodQtd, setProdQtd] = useState("");
    const [prodUnidade, setProdUnidade] = useState(firstProdType.defaultUnit);
    const [prodLote, setProdLote] = useState("");
    const [prodValorUnit, setProdValorUnit] = useState("");
    const [prodObs, setProdObs] = useState("");

    // Modal Lote
    const [batchModal, setBatchModal] = useState(false);
    const [batchNome, setBatchNome] = useState("");
    const [batchEspecie, setBatchEspecie] = useState(
        allowedSpecies[0]?.id || criadouroInfo.defaultSpecies
    );
    const [batchRaca, setBatchRaca] = useState("");
    const [batchQtd, setBatchQtd] = useState("10");
    const [batchLocal, setBatchLocal] = useState(criadouroInfo.defaultLocation);
    const [batchObs, setBatchObs] = useState("");

    // Modal Stock
    const [stockModal, setStockModal] = useState(false);
    const [stockNome, setStockNome] = useState("");
    const [stockCat, setStockCat] = useState("alimentos");
    const [stockQtd, setStockQtd] = useState("");
    const [stockMin, setStockMin] = useState("5");
    const [stockUnidade, setStockUnidade] = useState("kg");
    const [stockCusto, setStockCusto] = useState("");

    const producaoList = useMemo(
        () => (Array.isArray(farm?.producaoDiaria) ? farm.producaoDiaria : []),
        [farm?.producaoDiaria]
    );
    const lotesList = useMemo(
        () => (Array.isArray(farm?.lotesAnimais) ? farm.lotesAnimais : []),
        [farm?.lotesAnimais]
    );
    const stocksList = useMemo(
        () => (Array.isArray(farm?.stocksExploracao) ? farm.stocksExploracao : []),
        [farm?.stocksExploracao]
    );

    const prodSummary = useMemo(() => summarizeProduction(producaoList), [producaoList]);
    const batchSummary = useMemo(() => summarizeBatches(lotesList), [lotesList]);
    const lowStockAlerts = useMemo(() => getLowStockAlerts(stocksList), [stocksList]);

    const batchSpeciesInfo = getSpeciesInfo(batchEspecie);

    async function persistFarmPatch(patch) {
        if (!user || !farmId) return false;
        setSaving(true);
        try {
            const userDoc = doc(db, "users", user.uid);
            const snap = await getDoc(userDoc);
            const data = snap.data() || {};
            const allFarms = Array.isArray(data.fazendas) ? data.fazendas : [];

            let updatedCurrent = null;
            const nextFarms = allFarms.map((f) => {
                if (f.id !== farmId) return f;
                updatedCurrent = { ...f, ...patch };
                return updatedCurrent;
            });

            await updateDoc(userDoc, {
                fazendas: nextFarms,
                atualizadoEm: new Date(),
            });

            if (updatedCurrent && onFarmUpdated) {
                onFarmUpdated(updatedCurrent);
            }
            return true;
        } catch (err) {
            AlertMessage(`Erro ao salvar dados: ${err.message}`);
            return false;
        } finally {
            setSaving(false);
        }
    }

    function openQuickProduction(typeId) {
        const info = getProductionTypeInfo(typeId);
        setProdTipo(info.id);
        setProdUnidade(info.defaultUnit);
        setProdQtd("");
        setProdLote(lotesList[0]?.nome || "");
        setProdValorUnit("");
        setProdObs("");
        setProdModal(true);
    }

    async function handleSaveProduction() {
        const qtyNum = parseFloat(String(prodQtd || "").replace(",", "."));
        if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
            AlertMessage("Informe uma quantidade produzida maior que zero.");
            return;
        }

        const entry = createProductionRecord({
            tipo: prodTipo,
            quantidade: qtyNum,
            unidade: prodUnidade,
            loteNome: prodLote,
            valorUnitarioEstimado: prodValorUnit,
            obs: prodObs,
        });

        const ok = await persistFarmPatch({
            producaoDiaria: [entry, ...producaoList],
        });
        if (ok) setProdModal(false);
    }

    function handleDeleteProduction(prodId) {
        ConfirmAction(
            "Excluir registro de produção",
            "Deseja remover este lançamento de produção diária?",
            async () => {
                await persistFarmPatch({
                    producaoDiaria: producaoList.filter((p) => p.id !== prodId),
                });
            }
        );
    }

    async function handleSaveBatch() {
        if (!batchNome.trim()) {
            AlertMessage("Informe o nome do lote (ex: Poedeiras Lote 01 ou Apiário Norte).");
            return;
        }
        const entry = createBatchRecord({
            nome: batchNome,
            especie: batchEspecie,
            raca: batchRaca,
            quantidade: batchQtd,
            local: batchLocal,
            obs: batchObs,
        });

        const ok = await persistFarmPatch({
            lotesAnimais: [entry, ...lotesList],
        });
        if (ok) {
            setBatchModal(false);
            setBatchNome("");
            setBatchRaca("");
            setBatchQtd("10");
            setBatchObs("");
        }
    }

    async function handleAdjustBatchCount(batchId, delta) {
        const next = lotesList.map((b) =>
            b.id === batchId
                ? { ...b, quantidade: Math.max(0, (Number(b.quantidade) || 0) + delta) }
                : b
        );
        await persistFarmPatch({ lotesAnimais: next });
    }

    function handleDeleteBatch(batchId, name) {
        ConfirmAction(
            "Excluir lote",
            `Deseja excluir o lote "${name}"?`,
            async () => {
                await persistFarmPatch({
                    lotesAnimais: lotesList.filter((b) => b.id !== batchId),
                });
            }
        );
    }

    async function handleSaveStock() {
        if (!stockNome.trim()) {
            AlertMessage("Informe o nome do item de estoque (ex: Ração Postura, Cartelas 12 ovos).");
            return;
        }
        const entry = createFarmStockItem({
            nome: stockNome,
            categoria: stockCat,
            quantidade: stockQtd,
            estoqueMinimo: stockMin,
            unidade: stockUnidade,
            custoUnitario: stockCusto,
        });

        const ok = await persistFarmPatch({
            stocksExploracao: [entry, ...stocksList],
        });
        if (ok) {
            setStockModal(false);
            setStockNome("");
            setStockQtd("");
            setStockMin("5");
            setStockCusto("");
        }
    }

    async function handleAdjustStock(itemId, delta) {
        const next = adjustFarmStock(stocksList, itemId, delta);
        await persistFarmPatch({ stocksExploracao: next });
    }

    function handleDeleteStock(itemId, name) {
        ConfirmAction("Excluir item de stock", `Remover "${name}" do estoque?`, async () => {
            await persistFarmPatch({
                stocksExploracao: stocksList.filter((s) => s.id !== itemId),
            });
        });
    }

    return (
        <View style={appStyles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* ALERTA DE LIMIAR MÍNIMO DE STOCK (SEMPRE VISÍVEL QUANDO HOUVER) */}
                {lowStockAlerts.length > 0 ? (
                    <TouchableOpacity
                        style={styles.alertBanner}
                        onPress={() => setSubTab("stocks")}
                        activeOpacity={0.85}
                    >
                        <Ionicons name="warning" size={20} color={palette.danger} />
                        <View style={{ flex: 1 }}>
                            <Text style={styles.alertTitle}>
                                {lowStockAlerts.length}{" "}
                                {lowStockAlerts.length === 1
                                    ? "item abaixo do stock mínimo"
                                    : "itens abaixo do stock mínimo"}
                            </Text>
                            <Text style={styles.alertSub} numberOfLines={2}>
                                {lowStockAlerts
                                    .slice(0, 3)
                                    .map((a) => `${a.nome} (${a.quantidade} ${a.unidade})`)
                                    .join(" • ")}
                            </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={palette.danger} />
                    </TouchableOpacity>
                ) : null}

                {/* NAVEGAÇÃO INTERNA */}
                <View style={styles.subTabBar}>
                    {SUB_TABS.map((t) => {
                        const active = subTab === t.id;
                        const count =
                            t.id === "producao"
                                ? producaoList.length
                                : t.id === "lotes"
                                  ? lotesList.length
                                  : stocksList.length;
                        return (
                            <AnimatedPressable
                                key={t.id}
                                style={[
                                    styles.subTabPill,
                                    active && styles.subTabPillActive,
                                ]}
                                onPress={() => setSubTab(t.id)}
                                scaleTo={0.96}
                                haptic
                            >
                                <Ionicons
                                    name={t.icon}
                                    size={15}
                                    color={active ? palette.inkInverse : palette.inkSecondary}
                                />
                                <Text
                                    style={[
                                        styles.subTabText,
                                        active && styles.subTabTextActive,
                                    ]}
                                >
                                    {t.label} ({count})
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                {/* ==================== SUB-ABA 1: PRODUÇÃO DIÁRIA ==================== */}
                {subTab === "producao" ? (
                    <View>
                        <Text style={styles.sectionTitle}>Registro Rápido em Segundos</Text>
                        <Text style={styles.sectionSub}>
                            Toque no produto para lançar a colheita ou produção do dia
                        </Text>

                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.quickRow}
                        >
                            {allowedProductionTypes.map((pt) => (
                                <AnimatedPressable
                                    key={pt.id}
                                    style={styles.quickCard}
                                    onPress={() => openQuickProduction(pt.id)}
                                    scaleTo={0.95}
                                    haptic
                                >
                                    <View
                                        style={[
                                            styles.quickIcon,
                                            { backgroundColor: pt.accentBg },
                                        ]}
                                    >
                                        <Ionicons
                                            name={pt.icon}
                                            size={20}
                                            color={pt.accentColor}
                                        />
                                    </View>
                                    <Text style={styles.quickLabel}>{pt.label}</Text>
                                    <Text style={styles.quickUnit}>+ {pt.defaultUnit}</Text>
                                </AnimatedPressable>
                            ))}
                        </ScrollView>

                        {/* RESUMO ACUMULADO POR PRODUTO */}
                        {prodSummary.porTipo.length > 0 ? (
                            <View style={styles.card}>
                                <View style={styles.cardHeaderRow}>
                                    <Text style={styles.cardTitle}>Resumo da Produção</Text>
                                    {prodSummary.valorEstimado30d > 0 ? (
                                        <Badge
                                            label={`30d: R$ ${prodSummary.valorEstimado30d.toFixed(2).replace(".", ",")}`}
                                            variant="primary"
                                        />
                                    ) : null}
                                </View>
                                {prodSummary.porTipo.map((row) => (
                                    <View key={row.tipo} style={styles.summaryRow}>
                                        <Text style={styles.summaryLabel}>{row.label}</Text>
                                        <Text style={styles.summaryValues}>
                                            Hoje: {row.hoje} • 7d: {row.ultimos7d} • 30d:{" "}
                                            <Text style={{ fontWeight: "800", color: palette.primary }}>
                                                {row.ultimos30d} {row.unidade}
                                            </Text>
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        <Text style={[styles.sectionTitle, { marginTop: 8 }]}>
                            Histórico de Produção
                        </Text>

                        {producaoList.length === 0 ? (
                            <EmptyState
                                icon={firstProdType.icon || "cube-outline"}
                                title="Nenhuma produção registrada"
                                subtitle={`Registre ${allowedProductionTypes.map((p) => p.label.toLowerCase()).join(", ")} de ${criadouroInfo.label} tocando nos atalhos acima.`}
                                actionLabel="Registrar produção"
                                onAction={() => openQuickProduction(firstProdType.id)}
                            />
                        ) : (
                            producaoList.map((item) => {
                                const info = getProductionTypeInfo(item.tipo);
                                return (
                                    <View key={item.id} style={styles.itemCard}>
                                        <View
                                            style={[
                                                styles.itemIconBox,
                                                { backgroundColor: info.accentBg },
                                            ]}
                                        >
                                            <Ionicons
                                                name={info.icon}
                                                size={20}
                                                color={info.accentColor}
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.itemTitle}>
                                                {info.label}: {item.quantidade} {item.unidade}
                                            </Text>
                                            <Text style={styles.itemMeta}>
                                                {formatDate(item.data)}
                                                {item.loteNome ? ` • ${item.loteNome}` : ""}
                                                {item.valorEstimadoTotal > 0
                                                    ? ` • Est. R$ ${item.valorEstimadoTotal.toFixed(2).replace(".", ",")}`
                                                    : ""}
                                            </Text>
                                            {item.obs ? (
                                                <Text style={styles.itemObs}>{item.obs}</Text>
                                            ) : null}
                                        </View>
                                        <TouchableOpacity
                                            onPress={() => handleDeleteProduction(item.id)}
                                            style={styles.deleteBtn}
                                        >
                                            <Ionicons
                                                name="trash-outline"
                                                size={17}
                                                color={palette.danger}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}

                {/* ==================== SUB-ABA 2: LOTES DE CRIAÇÃO ==================== */}
                {subTab === "lotes" ? (
                    <View>
                        <View style={styles.heroCompact}>
                            <View style={styles.heroCompactCol}>
                                <Text style={styles.heroCompactVal}>
                                    {batchSummary.totalLotesAtivos}
                                </Text>
                                <Text style={styles.heroCompactLbl}>Lotes Ativos</Text>
                            </View>
                            <View style={styles.heroDivider} />
                            <View style={styles.heroCompactCol}>
                                <Text style={styles.heroCompactVal}>
                                    {batchSummary.totalUnidades}
                                </Text>
                                <Text style={styles.heroCompactLbl}>Animais / Colmeias</Text>
                            </View>
                        </View>

                        <CustomButton
                            buttonText="Novo Lote (Galinhas, Patos, Colmeias, Coelhos...)"
                            icon="add-circle-outline"
                            onPress={() => {
                                setBatchEspecie(farm?.especiePadrao || "ave");
                                setBatchModal(true);
                            }}
                            customTouchableStyle={{ marginBottom: spacing.md }}
                        />

                        {lotesList.length === 0 ? (
                            <EmptyState
                                icon="layers-outline"
                                title="Nenhum lote cadastrado"
                                subtitle="Agrupe galinhas poedeiras, patos, coelhos, cabras, ovelhas ou colmeias por lote para facilitar o manejo."
                                actionLabel="Criar primeiro lote"
                                onAction={() => setBatchModal(true)}
                            />
                        ) : (
                            lotesList.map((batch) => {
                                const sp = getSpeciesInfo(batch.especie);
                                return (
                                    <View key={batch.id} style={styles.card}>
                                        <View style={styles.cardHeaderRow}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.cardTitle}>{batch.nome}</Text>
                                                <Text style={styles.itemMeta}>
                                                    {sp.label}
                                                    {batch.raca ? ` • ${batch.raca}` : ""} •{" "}
                                                    {batch.local}
                                                </Text>
                                            </View>
                                            <Badge
                                                label={`${batch.quantidade} ${batch.unidade}`}
                                                variant="primary"
                                            />
                                        </View>

                                        {batch.obs ? (
                                            <Text style={styles.itemObs}>{batch.obs}</Text>
                                        ) : null}

                                        <View style={styles.stepperRow}>
                                            <View style={styles.stepperGroup}>
                                                <TouchableOpacity
                                                    style={styles.stepBtn}
                                                    disabled={saving}
                                                    onPress={() =>
                                                        handleAdjustBatchCount(batch.id, -1)
                                                    }
                                                >
                                                    <Text style={styles.stepBtnText}>-1</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.stepBtn}
                                                    disabled={saving}
                                                    onPress={() =>
                                                        handleAdjustBatchCount(batch.id, 1)
                                                    }
                                                >
                                                    <Text style={styles.stepBtnText}>+1</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.stepBtn}
                                                    disabled={saving}
                                                    onPress={() =>
                                                        handleAdjustBatchCount(batch.id, 5)
                                                    }
                                                >
                                                    <Text style={styles.stepBtnText}>+5</Text>
                                                </TouchableOpacity>
                                            </View>
                                            <TouchableOpacity
                                                onPress={() =>
                                                    handleDeleteBatch(batch.id, batch.nome)
                                                }
                                                style={styles.deleteBtn}
                                            >
                                                <Ionicons
                                                    name="trash-outline"
                                                    size={17}
                                                    color={palette.danger}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}

                {/* ==================== SUB-ABA 3: STOCKS & ALERTAS ==================== */}
                {subTab === "stocks" ? (
                    <View>
                        <CustomButton
                            buttonText="Adicionar Alimento, Embalagem ou Produto"
                            icon="cube-outline"
                            onPress={() => setStockModal(true)}
                            customTouchableStyle={{ marginBottom: spacing.md }}
                        />

                        {stocksList.length === 0 ? (
                            <EmptyState
                                icon="cube-outline"
                                title="Nenhum stock de exploração"
                                subtitle="Controle rações, milho, cartelas de ovos, potes de mel e embalagens com alerta automático de limiar mínimo."
                                actionLabel="Cadastrar primeiro item"
                                onAction={() => setStockModal(true)}
                            />
                        ) : (
                            stocksList.map((item) => {
                                const isZero = (Number(item.quantidade) || 0) <= 0;
                                const isLow =
                                    (Number(item.quantidade) || 0) <=
                                    (Number(item.estoqueMinimo) || 0);
                                const catInfo =
                                    FARM_STOCK_CATEGORIES.find((c) => c.id === item.categoria) ||
                                    FARM_STOCK_CATEGORIES[0];

                                return (
                                    <View
                                        key={item.id}
                                        style={[
                                            styles.card,
                                            isLow && {
                                                borderColor: isZero
                                                    ? palette.danger
                                                    : palette.warning,
                                            },
                                        ]}
                                    >
                                        <View style={styles.cardHeaderRow}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.cardTitle}>{item.nome}</Text>
                                                <Text style={styles.itemMeta}>
                                                    {catInfo.label} • Limiar mínimo:{" "}
                                                    {item.estoqueMinimo} {item.unidade}
                                                </Text>
                                            </View>
                                            <Badge
                                                label={
                                                    isZero
                                                        ? "ESGOTADO"
                                                        : isLow
                                                          ? `REPOR (${item.quantidade} ${item.unidade})`
                                                          : `${item.quantidade} ${item.unidade}`
                                                }
                                                variant={
                                                    isZero
                                                        ? "danger"
                                                        : isLow
                                                          ? "warning"
                                                          : "primary"
                                                }
                                            />
                                        </View>

                                        <View style={styles.stepperRow}>
                                            <View style={styles.stepperGroup}>
                                                <TouchableOpacity
                                                    style={styles.stepBtn}
                                                    disabled={saving}
                                                    onPress={() => handleAdjustStock(item.id, -1)}
                                                >
                                                    <Text style={styles.stepBtnText}>-1</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.stepBtn}
                                                    disabled={saving}
                                                    onPress={() => handleAdjustStock(item.id, 1)}
                                                >
                                                    <Text style={styles.stepBtnText}>+1</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.stepBtn}
                                                    disabled={saving}
                                                    onPress={() => handleAdjustStock(item.id, 10)}
                                                >
                                                    <Text style={styles.stepBtnText}>+10</Text>
                                                </TouchableOpacity>
                                            </View>
                                            <TouchableOpacity
                                                onPress={() =>
                                                    handleDeleteStock(item.id, item.nome)
                                                }
                                                style={styles.deleteBtn}
                                            >
                                                <Ionicons
                                                    name="trash-outline"
                                                    size={17}
                                                    color={palette.danger}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}
            </ScrollView>

            {/* MODAL: REGISTRAR PRODUÇÃO DIÁRIA */}
            <CustomModal
                modalVisible={prodModal}
                setModalVisible={setProdModal}
                modalTitle="Registrar Produção Diária"
            >
                <Text style={appStyles.fieldLabel}>Produto</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={prodTipo}
                        onValueChange={(val) => {
                            setProdTipo(val);
                            setProdUnidade(getProductionTypeInfo(val).defaultUnit);
                        }}
                    >
                        {allowedProductionTypes.map((pt) => (
                            <Picker.Item key={pt.id} label={pt.label} value={pt.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Quantidade produzida</Text>
                <RenderInput
                    icon="stats-chart-outline"
                    placeholder="Ex: 36"
                    value={prodQtd}
                    setValue={setProdQtd}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Unidade</Text>
                <RenderInput
                    icon="scale-outline"
                    placeholder="Ex: unid., dúzia, L, kg, filhotes"
                    value={prodUnidade}
                    setValue={setProdUnidade}
                />

                <Text style={appStyles.fieldLabel}>Lote / Origem (opcional)</Text>
                <RenderInput
                    icon="layers-outline"
                    placeholder="Ex: Galinhas Poedeiras #01 ou Apiário Norte"
                    value={prodLote}
                    setValue={setProdLote}
                />

                <Text style={appStyles.fieldLabel}>Valor unitário estimado (R$ — opcional)</Text>
                <RenderInput
                    icon="cash-outline"
                    placeholder="Ex: 1,20"
                    value={prodValorUnit}
                    setValue={setProdValorUnit}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Observação (opcional)</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Ex: Colheita da manhã, ovos caipiras grandes"
                    value={prodObs}
                    setValue={setProdObs}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setProdModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Salvando..." : "Salvar produção"}
                        disabled={saving}
                        onPress={handleSaveProduction}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* MODAL: NOVO LOTE DE CRIAÇÃO */}
            <CustomModal
                modalVisible={batchModal}
                setModalVisible={setBatchModal}
                modalTitle="Novo Lote de Criação"
            >
                <Text style={appStyles.fieldLabel}>Espécie do lote</Text>
                {allowedSpecies.length === 1 ? (
                    <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                            paddingHorizontal: 12,
                            paddingVertical: 10,
                            borderRadius: radius.md,
                            backgroundColor: criadouroInfo.accentBg,
                            marginBottom: 10,
                        }}
                    >
                        <Ionicons
                            name={criadouroInfo.icon || "paw-outline"}
                            size={16}
                            color={criadouroInfo.accentColor}
                        />
                        <Text
                            style={{
                                fontSize: 13.5,
                                fontWeight: "800",
                                color: criadouroInfo.accentColor,
                            }}
                        >
                            {allowedSpecies[0].label}
                        </Text>
                    </View>
                ) : (
                    <View style={appStyles.pickerContainer}>
                        <Picker
                            selectedValue={batchEspecie}
                            onValueChange={(val) => {
                                setBatchEspecie(val);
                                setBatchRaca("");
                            }}
                        >
                            {allowedSpecies.map((sp) => (
                                <Picker.Item key={sp.id} label={sp.label} value={sp.id} />
                            ))}
                        </Picker>
                    </View>
                )}

                <Text style={appStyles.fieldLabel}>Nome do lote</Text>
                <RenderInput
                    icon="layers-outline"
                    placeholder="Ex: Poedeiras Lote 01, Patos Pequim ou Apiário Sul"
                    value={batchNome}
                    setValue={setBatchNome}
                />

                <Text style={appStyles.fieldLabel}>Raça / Linhagem (opcional)</Text>
                <RenderInput
                    icon="paw-outline"
                    placeholder="Digite ou toque numa sugestão abaixo"
                    value={batchRaca}
                    setValue={setBatchRaca}
                />
                {batchSpeciesInfo.breeds?.length > 0 ? (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6, marginTop: -6, marginBottom: 12 }}
                    >
                        {batchSpeciesInfo.breeds.map((b) => (
                            <TouchableOpacity
                                key={b}
                                style={[
                                    styles.breedChip,
                                    batchRaca === b && styles.breedChipActive,
                                ]}
                                onPress={() => setBatchRaca(b)}
                            >
                                <Text style={styles.breedChipText}>{b}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                ) : null}

                <Text style={appStyles.fieldLabel}>Quantidade inicial (animais ou colmeias)</Text>
                <RenderInput
                    icon="calculator-outline"
                    placeholder="Ex: 40"
                    value={batchQtd}
                    setValue={setBatchQtd}
                    keyboardType="number-pad"
                />

                <Text style={appStyles.fieldLabel}>Local / Galpão / Setor</Text>
                <RenderInput
                    icon="location-outline"
                    placeholder="Ex: Galinheiro 02, Lago dos Patos, Apiário Norte"
                    value={batchLocal}
                    setValue={setBatchLocal}
                />

                <Text style={appStyles.fieldLabel}>Observações (opcional)</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Vacinação, alimentação ou manejo"
                    value={batchObs}
                    setValue={setBatchObs}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setBatchModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Salvando..." : "Criar lote"}
                        disabled={saving}
                        onPress={handleSaveBatch}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* MODAL: NOVO STOCK */}
            <CustomModal
                modalVisible={stockModal}
                setModalVisible={setStockModal}
                modalTitle="Novo Item de Stock"
            >
                <Text style={appStyles.fieldLabel}>Categoria</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={stockCat} onValueChange={setStockCat}>
                        {FARM_STOCK_CATEGORIES.map((c) => (
                            <Picker.Item key={c.id} label={c.label} value={c.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Nome do item</Text>
                <RenderInput
                    icon="cube-outline"
                    placeholder="Ex: Ração Postura, Cartelas p/ 12 ovos, Potes de Mel 500g"
                    value={stockNome}
                    setValue={setStockNome}
                />

                <Text style={appStyles.fieldLabel}>Quantidade atual</Text>
                <RenderInput
                    icon="layers-outline"
                    placeholder="Ex: 25"
                    value={stockQtd}
                    setValue={setStockQtd}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Alerta de limiar mínimo</Text>
                <RenderInput
                    icon="warning-outline"
                    placeholder="Ex: 5"
                    value={stockMin}
                    setValue={setStockMin}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Unidade</Text>
                <RenderInput
                    icon="scale-outline"
                    placeholder="Ex: kg, sacos, unid., potes"
                    value={stockUnidade}
                    setValue={setStockUnidade}
                />

                <Text style={appStyles.fieldLabel}>Custo unitário (R$ — opcional)</Text>
                <RenderInput
                    icon="cash-outline"
                    placeholder="Ex: 4,50"
                    value={stockCusto}
                    setValue={setStockCusto}
                    keyboardType="decimal-pad"
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setStockModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Salvando..." : "Adicionar stock"}
                        disabled={saving}
                        onPress={handleSaveStock}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingBottom: 60,
        maxWidth: 920,
        width: "100%",
        alignSelf: "center",
    },
    alertBanner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.dangerSoft,
        borderWidth: 1,
        borderColor: "#F5C2C2",
        borderRadius: radius.md,
        padding: 12,
        marginBottom: spacing.md,
    },
    alertTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.danger,
    },
    alertSub: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    subTabBar: {
        flexDirection: "row",
        gap: 8,
        marginBottom: spacing.md,
    },
    subTabPill: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 10,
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
    sectionTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    sectionSub: {
        fontSize: 12,
        color: palette.inkMuted,
        marginTop: 2,
        marginBottom: spacing.sm,
    },
    quickRow: {
        gap: 10,
        paddingVertical: 6,
        marginBottom: spacing.md,
    },
    quickCard: {
        width: 112,
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: 12,
        alignItems: "center",
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    quickIcon: {
        width: 40,
        height: 40,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 6,
    },
    quickLabel: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.ink,
        textAlign: "center",
    },
    quickUnit: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.primary,
        marginTop: 2,
    },
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        marginBottom: 6,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
    },
    summaryRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 6,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
        gap: 8,
    },
    summaryLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
    },
    summaryValues: {
        fontSize: 12,
        color: palette.inkSecondary,
        flexShrink: 1,
        textAlign: "right",
    },
    itemCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.surface,
        borderRadius: radius.md,
        padding: 12,
        marginTop: 8,
        borderWidth: 1,
        borderColor: palette.border,
    },
    itemIconBox: {
        width: 40,
        height: 40,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
    },
    itemTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
    },
    itemMeta: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    itemObs: {
        fontSize: 12,
        color: palette.inkMuted,
        fontStyle: "italic",
        marginTop: 4,
    },
    deleteBtn: {
        width: 34,
        height: 34,
        borderRadius: radius.sm,
        backgroundColor: palette.dangerSoft,
        alignItems: "center",
        justifyContent: "center",
    },
    heroCompact: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: palette.primary,
        borderRadius: radius.lg,
        paddingVertical: 14,
        marginBottom: spacing.md,
        ...shadows.card,
    },
    heroCompactCol: {
        flex: 1,
        alignItems: "center",
    },
    heroCompactVal: {
        fontSize: 22,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    heroCompactLbl: {
        fontSize: 12,
        fontWeight: "600",
        color: "rgba(255,255,255,0.85)",
    },
    heroDivider: {
        width: 1,
        height: 30,
        backgroundColor: "rgba(255,255,255,0.22)",
    },
    stepperRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    stepperGroup: {
        flexDirection: "row",
        gap: 8,
    },
    stepBtn: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: radius.pill,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    stepBtnText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    breedChip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.borderStrong,
    },
    breedChipActive: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primary,
    },
    breedChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
});
