import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import {
    CUSTO_CATEGORIAS,
    calculateManagerialMap,
    formatCurrencyBRL,
    formatDecimalBR,
} from "../../functions/livestock";
import { checkNumericValues, formatDate, toIsoDate } from "../../functions/app";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import { usePagination } from "../../hooks/usePagination";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";
import CustomModal from "../CustomModal";
import FloatButton from "../FloatButton";
import PaginationFooter from "../ui/PaginationFooter";
import EmptyState from "../ui/EmptyState";
import MarketWeatherBar from "../ui/MarketWeatherBar";

function StatBox({ icon, label, value, sub, accentBg, accentColor }) {
    return (
        <View style={styles.statBox}>
            <View style={[styles.statIcon, { backgroundColor: accentBg }]}>
                <Ionicons name={icon} size={18} color={accentColor} />
            </View>
            <Text style={styles.statValue} numberOfLines={1}>
                {value}
            </Text>
            <Text style={styles.statLabel}>{label}</Text>
            {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
        </View>
    );
}

export default function ManagerialRoute({ farmId, farm, filteredAnimals, onFarmUpdated }) {
    const { user } = useAuth();
    const [precoArroba, setPrecoArroba] = useState(String(farm?.precoArroba ?? 320));
    const [areaHa, setAreaHa] = useState(String(farm?.areaHa ?? 0));
    const [rendimentoPct, setRendimentoPct] = useState(String(farm?.rendimentoCarcacaPct ?? 50));
    const [savingParams, setSavingParams] = useState(false);

    const [costModalVisible, setCostModalVisible] = useState(false);
    const [costCategoria, setCostCategoria] = useState("nutricao");
    const [costDescricao, setCostDescricao] = useState("");
    const [costValor, setCostValor] = useState("");
    const [savingCost, setSavingCost] = useState(false);

    useEffect(() => {
        if (farm) {
            setPrecoArroba(String(farm.precoArroba ?? 320));
            setAreaHa(String(farm.areaHa ?? 0));
            setRendimentoPct(String(farm.rendimentoCarcacaPct ?? 50));
        }
    }, [farm?.id, farm?.precoArroba, farm?.areaHa, farm?.rendimentoCarcacaPct]);

    const custos = Array.isArray(farm?.custos) ? farm.custos : [];

    const mapa = calculateManagerialMap({
        animals: filteredAnimals,
        precoArroba,
        rendimentoCarcacaPct: rendimentoPct,
        areaHa,
        custos,
    });

    const { visibleItems, hasMore, isLoadingMore, showingCount, totalCount, loadMore } =
        usePagination(custos, { pageSize: 8, resetKey: String(custos.length) });

    async function handleSaveParameters() {
        if (!user) return;
        setSavingParams(true);
        try {
            const pArroba = checkNumericValues(precoArroba, true) || 320;
            const area = checkNumericValues(areaHa, true);
            const rend = Math.min(Math.max(checkNumericValues(rendimentoPct, true) || 50, 30), 75);

            const userDoc = doc(db, "users", user.uid);
            const snap = await getDoc(userDoc);
            const data = snap.data() || {};

            const updatedFarms = (data.fazendas || []).map((f) =>
                f.id === farmId
                    ? { ...f, precoArroba: pArroba, areaHa: area, rendimentoCarcacaPct: rend }
                    : f
            );

            await updateDoc(userDoc, {
                fazendas: updatedFarms,
                atualizadoEm: new Date(),
            });

            const updatedFarm = updatedFarms.find((f) => f.id === farmId);
            if (updatedFarm && onFarmUpdated) onFarmUpdated(updatedFarm);
            AlertMessage("Parâmetros do Mapa Gerencial atualizados com sucesso!", "Salvo");
        } catch (error) {
            AlertMessage(`Erro ao atualizar parâmetros: ${error.message}`);
        } finally {
            setSavingParams(false);
        }
    }

    async function handleAddCost() {
        if (!user) return;
        const val = checkNumericValues(costValor, true);
        if (!costDescricao.trim() || val <= 0) {
            AlertMessage("Informe a descrição e um valor maior que zero.");
            return;
        }

        setSavingCost(true);
        try {
            const newCost = {
                id: v4(),
                categoria: costCategoria,
                descricao: costDescricao.trim(),
                valor: val,
                data: toIsoDate(new Date()),
            };

            const userDoc = doc(db, "users", user.uid);
            const snap = await getDoc(userDoc);
            const data = snap.data() || {};

            const updatedFarms = (data.fazendas || []).map((f) =>
                f.id === farmId ? { ...f, custos: [newCost, ...(f.custos || [])] } : f
            );

            await updateDoc(userDoc, {
                fazendas: updatedFarms,
                atualizadoEm: new Date(),
            });

            const updatedFarm = updatedFarms.find((f) => f.id === farmId);
            if (updatedFarm && onFarmUpdated) onFarmUpdated(updatedFarm);

            setCostModalVisible(false);
            setCostDescricao("");
            setCostValor("");
        } catch (error) {
            AlertMessage(`Erro ao lançar custo: ${error.message}`);
        } finally {
            setSavingCost(false);
        }
    }

    function handleDeleteCost(costId) {
        ConfirmAction("Excluir custo", "Deseja remover este lançamento operacional?", async () => {
            if (!user) return;
            try {
                const userDoc = doc(db, "users", user.uid);
                const snap = await getDoc(userDoc);
                const data = snap.data() || {};

                const updatedFarms = (data.fazendas || []).map((f) =>
                    f.id === farmId
                        ? { ...f, custos: (f.custos || []).filter((c) => c.id !== costId) }
                        : f
                );

                await updateDoc(userDoc, {
                    fazendas: updatedFarms,
                    atualizadoEm: new Date(),
                });

                const updatedFarm = updatedFarms.find((f) => f.id === farmId);
                if (updatedFarm && onFarmUpdated) onFarmUpdated(updatedFarm);
            } catch (error) {
                AlertMessage(`Erro ao excluir custo: ${error.message}`);
            }
        });
    }

    return (
        <View style={{ flex: 1, backgroundColor: palette.canvas }}>
            <ScrollView
                style={appStyles.container}
                contentContainerStyle={{ paddingBottom: 100 }}
                showsVerticalScrollIndicator={false}
            >
                {/* Hero Patrimonial */}
                <View style={styles.heroCard}>
                    <Text style={styles.heroEyebrow}>VALOR ESTIMADO DO REBANHO</Text>
                    <Text style={styles.heroAmount}>{formatCurrencyBRL(mapa.valorTotalRebanho)}</Text>
                    <View style={styles.heroSubRow}>
                        <Text style={styles.heroSubText}>
                            {formatDecimalBR(mapa.totalArrobas, 1)} @ totais
                        </Text>
                        <Text style={styles.heroDot}>•</Text>
                        <Text style={styles.heroSubText}>
                            Média {formatCurrencyBRL(mapa.valorMedioPorAnimal)}/cab.
                        </Text>
                    </View>
                </View>

                {/* Mercado Agro (@, Milho, Ovos, Leite) + Câmbio recolhido + Clima/ITU */}
                <MarketWeatherBar
                    city={farm?.endereco || "São Paulo"}
                    patrimonioBrl={mapa.valorTotalRebanho}
                    customArrobaBrl={parseFloat(String(precoArroba || "320").replace(",", ".")) || 320}
                    showFinanceBenchmarks
                />

                {/* Parâmetros de Mercado ao Vivo */}
                <View style={styles.sectionCard}>
                    <Text style={styles.cardTitle}>Mapa Gerencial — Mercado & Área</Text>
                    <Text style={styles.cardHint}>
                        Ajuste o valor da @ de acordo com o mercado para recalcular o patrimônio na hora.
                    </Text>

                    <Text style={appStyles.fieldLabel}>Valor da @ (R$)</Text>
                    <RenderInput
                        icon="cash-outline"
                        placeholder="Ex: 320"
                        value={precoArroba}
                        setValue={setPrecoArroba}
                        keyboardType="decimal-pad"
                    />

                    <View style={styles.inlineRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={appStyles.fieldLabel}>Área (ha)</Text>
                            <RenderInput
                                icon="map-outline"
                                placeholder="Ex: 100"
                                value={areaHa}
                                setValue={setAreaHa}
                                keyboardType="decimal-pad"
                            />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={appStyles.fieldLabel}>Rendimento (%)</Text>
                            <RenderInput
                                icon="pie-chart-outline"
                                placeholder="50"
                                value={rendimentoPct}
                                setValue={setRendimentoPct}
                                keyboardType="decimal-pad"
                            />
                        </View>
                    </View>

                    <CustomButton
                        buttonText={savingParams ? "Salvando..." : "Salvar cotação e área"}
                        icon="save-outline"
                        disabled={savingParams}
                        onPress={handleSaveParameters}
                    />
                </View>

                {/* Indicadores Pecuários Chave */}
                <Text style={styles.sectionHeading}>Principais Indicadores Pecuários</Text>
                <View style={styles.statsGrid}>
                    <StatBox
                        icon="pricetag-outline"
                        label="Preço médio da @"
                        value={formatCurrencyBRL(mapa.precoArroba)}
                        sub={`Rend. ${mapa.rendimentoCarcacaPct}%`}
                        accentBg={palette.primarySoft}
                        accentColor={palette.primary}
                    />
                    <StatBox
                        icon="leaf-outline"
                        label="Produtividade"
                        value={`${formatDecimalBR(mapa.produtividadeArrobaHaAno, 2)} @/ha`}
                        sub={
                            mapa.areaHa > 0
                                ? `${formatDecimalBR(mapa.lotacaoCabecasHa, 2)} cab./ha`
                                : "Informe a área (ha)"
                        }
                        accentBg={palette.successSoft}
                        accentColor={palette.success}
                    />
                    <StatBox
                        icon="wallet-outline"
                        label="Custo Operacional"
                        value={formatCurrencyBRL(mapa.custoOperacionalTotal)}
                        sub={`${custos.length} lançamento(s)`}
                        accentBg={palette.warningSoft}
                        accentColor={palette.warning}
                    />
                    <StatBox
                        icon="calculator-outline"
                        label="Custo Unitário"
                        value={formatCurrencyBRL(mapa.custoUnitarioPorAnimal)}
                        sub={`Custo/@: ${formatCurrencyBRL(mapa.custoPorArroba)}`}
                        accentBg={palette.infoSoft}
                        accentColor={palette.info}
                    />
                </View>

                {/* Custos Operacionais Paginados */}
                <View style={styles.sectionCard}>
                    <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardTitle}>Custos Operacionais</Text>
                        <Text style={styles.marginBadge}>
                            Margem: {formatCurrencyBRL(mapa.margemBrutaEstimada)}
                        </Text>
                    </View>

                    {visibleItems.length === 0 ? (
                        <EmptyState
                            icon="wallet-outline"
                            title="Sem custos lançados"
                            subtitle="Lance nutrição, sanidade, pastagem e mão de obra para calcular o custo unitário por animal."
                            actionLabel="Lançar custo"
                            onAction={() => setCostModalVisible(true)}
                        />
                    ) : (
                        <>
                            {visibleItems.map((c) => {
                                const catLabel =
                                    CUSTO_CATEGORIAS.find((x) => x.id === c.categoria)?.label ||
                                    c.categoria;
                                return (
                                    <View key={c.id} style={styles.costRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.costDesc}>{c.descricao}</Text>
                                            <Text style={styles.costMeta}>
                                                {catLabel} • {formatDate(c.data)}
                                            </Text>
                                        </View>
                                        <Text style={styles.costVal}>
                                            {formatCurrencyBRL(c.valor)}
                                        </Text>
                                        <TouchableOpacity
                                            onPress={() => handleDeleteCost(c.id)}
                                            style={styles.deleteBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Ionicons
                                                name="trash-outline"
                                                size={16}
                                                color={palette.danger}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                );
                            })}

                            <PaginationFooter
                                showingCount={showingCount}
                                totalCount={totalCount}
                                hasMore={hasMore}
                                isLoadingMore={isLoadingMore}
                                onLoadMore={loadMore}
                                itemLabel="custos"
                            />
                        </>
                    )}
                </View>
            </ScrollView>

            <FloatButton iconName="add" onPress={() => setCostModalVisible(true)} />

            <CustomModal
                modalVisible={costModalVisible}
                setModalVisible={setCostModalVisible}
                modalTitle="Lançar Custo Operacional"
            >
                <Text style={appStyles.fieldLabel}>Categoria</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={costCategoria}
                        onValueChange={(v) => setCostCategoria(v)}
                    >
                        {CUSTO_CATEGORIAS.map((c) => (
                            <Picker.Item key={c.id} label={c.label} value={c.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Descrição</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Ex: Sal mineral 40 sacos, Vacina aftosa..."
                    value={costDescricao}
                    setValue={setCostDescricao}
                />

                <Text style={appStyles.fieldLabel}>Valor (R$)</Text>
                <RenderInput
                    icon="cash-outline"
                    placeholder="Ex: 1850,00"
                    value={costValor}
                    setValue={setCostValor}
                    keyboardType="decimal-pad"
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setCostModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={savingCost ? "Salvando..." : "Adicionar"}
                        disabled={savingCost}
                        onPress={handleAddCost}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    heroCard: {
        backgroundColor: palette.primary,
        borderRadius: radius.lg,
        padding: spacing.xl,
        marginBottom: spacing.md,
        ...shadows.floating,
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: "800",
        color: "rgba(255,255,255,0.78)",
        letterSpacing: 0.7,
    },
    heroAmount: {
        fontSize: 30,
        fontWeight: "800",
        color: palette.inkInverse,
        marginTop: 4,
    },
    heroSubRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 8,
    },
    heroSubText: {
        fontSize: 13,
        fontWeight: "600",
        color: "rgba(255,255,255,0.9)",
    },
    heroDot: {
        color: "rgba(255,255,255,0.5)",
    },
    sectionHeading: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    sectionCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.sm,
        flexWrap: "wrap",
        gap: 6,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    cardHint: {
        fontSize: 13,
        color: palette.inkSecondary,
        marginTop: 4,
        marginBottom: spacing.md,
    },
    inlineRow: {
        flexDirection: "row",
        gap: 10,
    },
    statsGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    statBox: {
        width: "47.8%",
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    statIcon: {
        width: 34,
        height: 34,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
    },
    statValue: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
    },
    statLabel: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
        marginTop: 2,
    },
    statSub: {
        fontSize: 11,
        color: palette.inkMuted,
        marginTop: 2,
    },
    marginBadge: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.primaryDark,
        backgroundColor: palette.primarySoft,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radius.pill,
    },
    costRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
        gap: 8,
    },
    costDesc: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    costMeta: {
        fontSize: 12,
        color: palette.inkMuted,
        marginTop: 2,
    },
    costVal: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.danger,
    },
    deleteBtn: {
        width: 30,
        height: 30,
        borderRadius: radius.sm,
        backgroundColor: palette.dangerSoft,
        alignItems: "center",
        justifyContent: "center",
    },
});
