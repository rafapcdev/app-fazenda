import React, { useState, useMemo } from "react";
import { View, Text, FlatList, RefreshControl, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { formatDate, toIsoDate } from "../../functions/app";
import { AlertMessage } from "../../functions/Alert";
import { usePagination } from "../../hooks/usePagination";
import SearchFilterBar from "../ui/SearchFilterBar";
import PaginationFooter from "../ui/PaginationFooter";
import EmptyState from "../ui/EmptyState";
import Badge from "../ui/Badge";
import FloatButton from "../FloatButton";
import CustomModal from "../CustomModal";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";

const MovementCard = React.memo(function MovementCard({ item }) {
    return (
        <View style={styles.card}>
            <View style={styles.cardTop}>
                <Badge label={formatDate(item.data) || item.data} icon="calendar-outline" variant="primary" />
                {item.animalBrinco ? <Badge label={`#${item.animalBrinco}`} variant="neutral" /> : null}
            </View>

            <Text style={styles.animalTitle}>{item.animalNome}</Text>

            <View style={styles.routeBox}>
                <View style={styles.routeEnd}>
                    <Text style={styles.routeLabel}>ORIGEM</Text>
                    <Text style={styles.routePlace} numberOfLines={1}>
                        {item.origem}
                    </Text>
                </View>
                <Ionicons name="arrow-forward-circle" size={24} color={palette.primary} />
                <View style={styles.routeEnd}>
                    <Text style={styles.routeLabel}>DESTINO</Text>
                    <Text style={[styles.routePlace, { color: palette.primaryDark }]} numberOfLines={1}>
                        {item.destino}
                    </Text>
                </View>
            </View>

            {item.motivo ? (
                <Text style={styles.motivoText}>Motivo: {item.motivo}</Text>
            ) : null}
        </View>
    );
});

export default function MovementsRoute({
    farmId,
    farm,
    filteredAnimals,
    setFilteredAnimals,
    onFarmUpdated,
    refreshing = false,
    onRefresh,
}) {
    const { user } = useAuth();
    const [searchQuery, setSearchQuery] = useState("");
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedAnimalId, setSelectedAnimalId] = useState(filteredAnimals[0]?.id || "");
    const [destino, setDestino] = useState("");
    const [motivo, setMotivo] = useState("Rotação de pastagem");
    const [saving, setSaving] = useState(false);

    const movimentacoes = Array.isArray(farm?.movimentacoes) ? farm.movimentacoes : [];

    const pastoSummary = useMemo(() => {
        const counts = filteredAnimals.reduce((acc, a) => {
            const p = a.pasto || "Pasto Geral";
            acc[p] = (acc[p] || 0) + 1;
            return acc;
        }, {});
        return Object.entries(counts).sort((a, b) => b[1] - a[1]);
    }, [filteredAnimals]);

    const filteredMovements = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return movimentacoes;
        return movimentacoes.filter(
            (m) =>
                (m.animalNome || "").toLowerCase().includes(q) ||
                (m.origem || "").toLowerCase().includes(q) ||
                (m.destino || "").toLowerCase().includes(q) ||
                (m.motivo || "").toLowerCase().includes(q)
        );
    }, [movimentacoes, searchQuery]);

    const { visibleItems, hasMore, isLoadingMore, showingCount, totalCount, loadMore } =
        usePagination(filteredMovements, { pageSize: 10, resetKey: searchQuery });

    async function handleAddMovement() {
        if (!user) return;
        const target = filteredAnimals.find((a) => a.id === selectedAnimalId) || filteredAnimals[0];
        if (!target) {
            AlertMessage("Cadastre ao menos um animal antes de registrar movimentações.");
            return;
        }
        if (!destino.trim()) {
            AlertMessage("Informe o pasto/piquete/lote de destino.");
            return;
        }

        setSaving(true);
        try {
            const movement = {
                id: v4(),
                animalId: target.id,
                animalNome: target.nome,
                animalBrinco: target.brinco || "",
                animalSisbov: target.sisbov || "",
                origem: target.pasto || "Pasto Geral",
                destino: destino.trim(),
                motivo: motivo.trim() || "Manejo interno",
                data: toIsoDate(new Date()),
            };

            const userDoc = doc(db, "users", user.uid);
            const snap = await getDoc(userDoc);
            const data = snap.data() || {};

            const updatedAnimals = (data.animais || []).map((a) =>
                a.id === target.id ? { ...a, pasto: destino.trim() } : a
            );
            const updatedFarms = (data.fazendas || []).map((f) =>
                f.id === farmId
                    ? { ...f, movimentacoes: [movement, ...(f.movimentacoes || [])] }
                    : f
            );

            await updateDoc(userDoc, {
                animais: updatedAnimals,
                fazendas: updatedFarms,
                atualizadoEm: new Date(),
            });

            setFilteredAnimals((prev) =>
                prev.map((a) => (a.id === target.id ? { ...a, pasto: destino.trim() } : a))
            );
            const updatedFarm = updatedFarms.find((f) => f.id === farmId);
            if (updatedFarm && onFarmUpdated) onFarmUpdated(updatedFarm);

            setModalVisible(false);
            setDestino("");
        } catch (error) {
            AlertMessage(`Erro ao registrar movimentação: ${error.message}`);
        } finally {
            setSaving(false);
        }
    }

    return (
        <View style={appStyles.container}>
            <FlatList
                data={visibleItems}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                windowSize={5}
                onEndReached={loadMore}
                onEndReachedThreshold={0.4}
                refreshControl={
                    onRefresh ? (
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            colors={[palette.primary]}
                            tintColor={palette.primary}
                        />
                    ) : undefined
                }
                ListHeaderComponent={
                    <View>
                        {pastoSummary.length > 0 ? (
                            <View style={styles.summaryCard}>
                                <Text style={styles.summaryTitle}>Ocupação Atual por Pasto / Lote</Text>
                                <View style={styles.pastoWrap}>
                                    {pastoSummary.map(([pasto, qty]) => (
                                        <Badge
                                            key={pasto}
                                            label={`${pasto}: ${qty}`}
                                            icon="map-outline"
                                            variant="primary"
                                        />
                                    ))}
                                </View>
                            </View>
                        ) : null}

                        {movimentacoes.length > 0 ? (
                            <SearchFilterBar
                                searchQuery={searchQuery}
                                onSearchChange={setSearchQuery}
                                placeholder="Buscar animal, pasto de origem, destino ou motivo..."
                            />
                        ) : null}
                    </View>
                }
                renderItem={({ item }) => <MovementCard item={item} />}
                ListEmptyComponent={
                    <EmptyState
                        icon="swap-horizontal-outline"
                        title="Nenhuma movimentação registrada"
                        subtitle="Controle trocas de pasto, piquete, apartação ou entrada em confinamento."
                        actionLabel={filteredAnimals.length > 0 ? "Nova movimentação" : undefined}
                        onAction={() => {
                            setSelectedAnimalId(filteredAnimals[0]?.id || "");
                            setModalVisible(true);
                        }}
                    />
                }
                ListFooterComponent={
                    <PaginationFooter
                        showingCount={showingCount}
                        totalCount={totalCount}
                        hasMore={hasMore}
                        isLoadingMore={isLoadingMore}
                        onLoadMore={loadMore}
                        itemLabel="movimentações"
                    />
                }
            />

            {filteredAnimals.length > 0 ? (
                <FloatButton
                    iconName="swap-horizontal"
                    onPress={() => {
                        setSelectedAnimalId(filteredAnimals[0]?.id || "");
                        setModalVisible(true);
                    }}
                />
            ) : null}

            <CustomModal
                modalVisible={modalVisible}
                setModalVisible={setModalVisible}
                modalTitle="Registrar Movimentação"
            >
                <Text style={appStyles.fieldLabel}>Animal</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={selectedAnimalId}
                        onValueChange={(v) => setSelectedAnimalId(v)}
                    >
                        {filteredAnimals.map((a) => (
                            <Picker.Item
                                key={a.id}
                                label={`${a.nome} (${a.pasto || "Pasto Geral"})`}
                                value={a.id}
                            />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Pasto / Piquete / Lote de destino</Text>
                <RenderInput
                    icon="map-outline"
                    placeholder="Ex: Pasto 04, Curral, Confinamento B"
                    value={destino}
                    setValue={setDestino}
                />

                <Text style={appStyles.fieldLabel}>Motivo</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Ex: Rotação de pasto, desmama, engorda..."
                    value={motivo}
                    setValue={setMotivo}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Salvando..." : "Registrar"}
                        disabled={saving}
                        onPress={handleAddMovement}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    summaryCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    summaryTitle: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    pastoWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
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
    cardTop: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 8,
    },
    animalTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 10,
    },
    routeBox: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: spacing.md,
        gap: 8,
    },
    routeEnd: {
        flex: 1,
    },
    routeLabel: {
        fontSize: 10,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    routePlace: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
        marginTop: 2,
    },
    motivoText: {
        marginTop: 10,
        fontSize: 13,
        color: palette.inkSecondary,
    },
});
