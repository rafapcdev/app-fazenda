import {
    View,
    Text,
    FlatList,
    RefreshControl,
    StyleSheet,
} from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useState, useMemo, useCallback } from "react";
import { Ionicons } from "@expo/vector-icons";
import FloatButton from "../../components/FloatButton";
import InseminationCard from "../../components/cards/InseminationCard";
import SkeletonList from "../../components/ui/SkeletonCard";
import EmptyState from "../../components/ui/EmptyState";
import SearchFilterBar from "../../components/ui/SearchFilterBar";
import PaginationFooter from "../../components/ui/PaginationFooter";
import { usePagination } from "../../hooks/usePagination";
import { appStyles, palette, radius, spacing } from "../../styles/app";
import CustomModal from "../../components/CustomModal";
import RenderInput from "../../components/RenderInput";
import RenderInputDate from "../../components/RenderInputDate";
import DatePickerToggle from "../../components/DatePickerToggle";
import {
    formatDate,
    getBirthEstimate,
    getGestationDays,
    getSpeciesInfo,
    transformToDate,
    toIsoDate,
    checkFormInseminacao,
} from "../../functions/app";
import { Picker } from "@react-native-picker/picker";
import CustomButton from "../../components/CustomButton";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { accountRef, readAccount, updateAccount } from "@/src/offline/runtimeSync";
import { useAuth } from "@/contexts/AuthContext";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import { applyAutomaticStockDeduction } from "../../functions/inventoryProtocols";

function createInitialInseminacao() {
    return {
        id: "",
        dataInseminacao: new Date(),
        dataConfirmacao: new Date(),
        tipoInseminacao: "Monta natural",
        reprodutorUsado: "",
        resultado: "pendente",
        itemEstoqueId: "",
        quantidadeDose: "1",
    };
}

export default function Inseminacao() {
    const { user, dataVersion } = useAuth();
    const { id } = useLocalSearchParams();
    const [inseminacaoList, setInseminacaoList] = useState([]);
    const [animals, setAnimals] = useState([]);
    const [farms, setFarms] = useState([]);
    const [currentFarm, setCurrentFarm] = useState(null);
    const [currentAnimal, setCurrentAnimal] = useState(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [showInseminacaoDate, setShowInseminacaoDate] = useState(false);
    const [newInseminacao, setNewInseminacao] = useState(createInitialInseminacao);
    const [showDateConfirmationInseminacao, setShowDateConfirmationInseminacao] = useState(false);
    const navigation = useNavigation();
    const [dataLoading, setDataLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("todos");

    const speciesInfo = getSpeciesInfo(currentAnimal?.especie);
    const gestationDays = getGestationDays(
        currentAnimal?.especie,
        currentAnimal?.gestacaoDiasCustom
    );

    const fetchData = useCallback(
        async (isPullRefresh = false) => {
            if (!user || !id) {
                setDataLoading(false);
                setRefreshing(false);
                return;
            }

            if (!isPullRefresh) setDataLoading(true);
            try {
                const userDoc = accountRef(user.uid);
                const userSnap = await readAccount(userDoc);
                const userData = userSnap.data() || {};

                const allAnimals = userData.animais || [];
                const allFarms = userData.fazendas || [];
                setAnimals(allAnimals);
                setFarms(allFarms);

                const filteredAnimal = allAnimals.find((an) => an.id === id) || null;
                setCurrentAnimal(filteredAnimal);
                setInseminacaoList(filteredAnimal?.inseminacao || []);
                setCurrentFarm(
                    allFarms.find((f) => f.id === filteredAnimal?.farmId) || null
                );

                const sp = getSpeciesInfo(filteredAnimal?.especie);
                navigation.setOptions({
                    title: filteredAnimal?.nome
                        ? `${filteredAnimal.nome} (${sp.label.split(" ")[0]})`
                        : "Reprodução",
                });
            } catch (error) {
                console.error("Erro ao buscar dados do Firestore:", error);
                AlertMessage(`Erro ao carregar registros de reprodução: ${error.message}`);
            } finally {
                setDataLoading(false);
                setRefreshing(false);
            }
        },
        [user, id, navigation]
    );

    useEffect(() => {
        navigation.setOptions({
            title: "Reprodução",
        });
        fetchData();
    }, [fetchData, navigation, dataVersion]);

    const filterChips = useMemo(() => {
        const countBy = (st) =>
            inseminacaoList.filter((i) => (i.resultado || "pendente") === st).length;
        return [
            { id: "todos", label: "Todos", count: inseminacaoList.length },
            { id: "positiva", label: "Positivas", count: countBy("positiva") },
            { id: "pendente", label: "Pendentes", count: countBy("pendente") },
            { id: "negativa", label: "Negativas", count: countBy("negativa") },
        ];
    }, [inseminacaoList]);

    const filteredRecords = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return inseminacaoList.filter((item) => {
            const st = item.resultado || "pendente";
            if (statusFilter !== "todos" && st !== statusFilter) return false;
            if (!q) return true;
            const rep = (item.reprodutorUsado || item.touroUsadoInseminacao || "").toLowerCase();
            const tipo = (item.tipoInseminacao || "").toLowerCase();
            return rep.includes(q) || tipo.includes(q);
        });
    }, [inseminacaoList, searchQuery, statusFilter]);

    const {
        visibleItems,
        hasMore,
        isLoadingMore,
        showingCount,
        totalCount,
        loadMore,
    } = usePagination(filteredRecords, {
        pageSize: 10,
        resetKey: `${searchQuery}|${statusFilter}`,
    });

    function resetForm() {
        setNewInseminacao(createInitialInseminacao());
        setIsEditing(false);
    }

    async function onSubmitAdd() {
        if (!user) return;
        if (!checkFormInseminacao(newInseminacao)) return;

        setDataLoading(true);
        try {
            let updatedFarmsPayload = null;
            let lowStockNotice = null;

            // Saída automática do estoque reprodutivo (ex: dose de sêmen / implante)
            if (newInseminacao.itemEstoqueId && currentFarm) {
                const deduction = applyAutomaticStockDeduction({
                    estoque: currentFarm.estoque || [],
                    itemId: newInseminacao.itemEstoqueId,
                    quantidade: newInseminacao.quantidadeDose || 1,
                    motivo: `Inseminação (${newInseminacao.tipoInseminacao})`,
                    animalId: currentAnimal?.id || id,
                    animalNome: currentAnimal?.nome || "",
                });

                if (!deduction.ok) {
                    AlertMessage(deduction.error);
                    setDataLoading(false);
                    return;
                }

                lowStockNotice = deduction.lowStockWarning;
                updatedFarmsPayload = farms.map((f) =>
                    f.id === currentFarm.id
                        ? {
                              ...f,
                              estoque: deduction.estoque,
                              estoqueLogs: [deduction.log, ...(f.estoqueLogs || [])],
                          }
                        : f
                );
            }

            const birthEstimateDate = getBirthEstimate(
                newInseminacao.dataInseminacao,
                false,
                currentAnimal?.especie || "bovino",
                currentAnimal?.gestacaoDiasCustom
            );

            const reprodutor = newInseminacao.reprodutorUsado.trim();
            const parsedInseminacaoToSubmit = {
                id: v4(),
                dataInseminacao: toIsoDate(newInseminacao.dataInseminacao),
                dataConfirmacao: toIsoDate(newInseminacao.dataConfirmacao),
                dataPrevisaoParto: toIsoDate(birthEstimateDate),
                tipoInseminacao: newInseminacao.tipoInseminacao,
                reprodutorUsado: reprodutor,
                touroUsadoInseminacao: reprodutor,
                resultado: newInseminacao.resultado || "pendente",
                itemEstoqueId: newInseminacao.itemEstoqueId || "",
            };

            const inseminacaoUpdated = [parsedInseminacaoToSubmit, ...inseminacaoList];
            const animalsUpdated = animals.map((animal) =>
                animal.id === id ? { ...animal, inseminacao: inseminacaoUpdated } : animal
            );

            const userDoc = accountRef(user.uid, { fazendas: farms, animais: animals });
            const firestoreUpdate = {
                animais: animalsUpdated,
                atualizadoEm: new Date(),
            };
            if (updatedFarmsPayload) {
                firestoreUpdate.fazendas = updatedFarmsPayload;
            }
            await updateAccount(userDoc, firestoreUpdate);

            setInseminacaoList(inseminacaoUpdated);
            setAnimals(animalsUpdated);
            if (updatedFarmsPayload) {
                setFarms(updatedFarmsPayload);
                setCurrentFarm(
                    updatedFarmsPayload.find((f) => f.id === currentFarm?.id) || null
                );
            }
            setModalVisible(false);
            resetForm();
            if (lowStockNotice) {
                AlertMessage(lowStockNotice, "Saída Automática • Estoque Baixo");
            }
        } catch (error) {
            console.error(error);
            AlertMessage(`Erro ao registrar cobertura/inseminação: ${error.message}`);
        } finally {
            setDataLoading(false);
        }
    }

    const onEdit = useCallback((item) => {
        setNewInseminacao({
            id: item.id,
            dataInseminacao: transformToDate(item.dataInseminacao) || new Date(),
            dataConfirmacao: transformToDate(item.dataConfirmacao) || new Date(),
            tipoInseminacao: item.tipoInseminacao || "Monta natural",
            reprodutorUsado: item.reprodutorUsado || item.touroUsadoInseminacao || "",
            resultado: item.resultado || "pendente",
        });
        setIsEditing(true);
        setModalVisible(true);
    }, []);

    async function onSubmitEdit() {
        if (!user) return;
        if (!checkFormInseminacao(newInseminacao)) return;

        setDataLoading(true);
        try {
            const birthEstimateDate = getBirthEstimate(
                newInseminacao.dataInseminacao,
                false,
                currentAnimal?.especie || "bovino",
                currentAnimal?.gestacaoDiasCustom
            );

            const reprodutor = newInseminacao.reprodutorUsado.trim();
            const parsedInseminacaoToSubmit = {
                id: newInseminacao.id,
                dataInseminacao: toIsoDate(newInseminacao.dataInseminacao),
                dataConfirmacao: toIsoDate(newInseminacao.dataConfirmacao),
                dataPrevisaoParto: toIsoDate(birthEstimateDate),
                tipoInseminacao: newInseminacao.tipoInseminacao,
                reprodutorUsado: reprodutor,
                touroUsadoInseminacao: reprodutor,
                resultado: newInseminacao.resultado || "pendente",
            };

            const inseminacaoUpdated = inseminacaoList.map((inseminacao) =>
                inseminacao.id === newInseminacao.id ? parsedInseminacaoToSubmit : inseminacao
            );
            const animalsUpdated = animals.map((animal) =>
                animal.id === id ? { ...animal, inseminacao: inseminacaoUpdated } : animal
            );

            const userDoc = accountRef(user.uid, { fazendas: farms, animais: animals });
            await updateAccount(userDoc, {
                animais: animalsUpdated,
                atualizadoEm: new Date(),
            });

            setInseminacaoList(inseminacaoUpdated);
            setAnimals(animalsUpdated);
            setModalVisible(false);
            resetForm();
        } catch (error) {
            console.error(error);
            AlertMessage(`Erro ao atualizar registro: ${error.message}`);
        } finally {
            setDataLoading(false);
        }
    }

    const onDelete = useCallback(
        (itemID) => {
            ConfirmAction(
                "Excluir registro",
                "Deseja realmente remover este registro de cobertura/inseminação?",
                async () => {
                    if (!user) return;
                    setDataLoading(true);
                    try {
                        const inseminacaoUpdated = inseminacaoList.filter(
                            (inseminacao) => inseminacao.id !== itemID
                        );
                        const animalsUpdated = animals.map((an) =>
                            an.id === id ? { ...an, inseminacao: inseminacaoUpdated } : an
                        );

                        const userDoc = accountRef(user.uid, { fazendas: farms, animais: animals });
                        await updateAccount(userDoc, {
                            animais: animalsUpdated,
                            atualizadoEm: new Date(),
                        });

                        setInseminacaoList(inseminacaoUpdated);
                        setAnimals(animalsUpdated);
                    } catch (error) {
                        console.error(error);
                        AlertMessage(`Erro ao excluir registro: ${error.message}`);
                    } finally {
                        setDataLoading(false);
                    }
                }
            );
        },
        [inseminacaoList, animals, farms, user, id]
    );

    if (dataLoading) {
        return (
            <View style={appStyles.container}>
                <SkeletonList count={3} />
            </View>
        );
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
                removeClippedSubviews={true}
                onEndReached={loadMore}
                onEndReachedThreshold={0.4}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchData(true);
                        }}
                        colors={[palette.primary]}
                        tintColor={palette.primary}
                    />
                }
                ListHeaderComponent={
                    <View>
                        <View style={styles.speciesBanner}>
                            <Ionicons name="leaf-outline" size={20} color={palette.primary} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.speciesBannerTitle}>{speciesInfo.label}</Text>
                                <Text style={styles.speciesBannerSub}>
                                    Gestação média: {gestationDays} dias • Ciclo estral:{" "}
                                    {speciesInfo.heatCycleDays} dias
                                </Text>
                            </View>
                        </View>

                        {inseminacaoList.length > 0 ? (
                            <SearchFilterBar
                                searchQuery={searchQuery}
                                onSearchChange={setSearchQuery}
                                placeholder={`Buscar ${speciesInfo.sireLabel.toLowerCase()} ou tipo...`}
                                chips={filterChips}
                                activeChip={statusFilter}
                                onChipSelect={setStatusFilter}
                            />
                        ) : null}
                    </View>
                }
                renderItem={({ item }) => (
                    <InseminationCard
                        item={item}
                        sireLabel={speciesInfo.sireLabel}
                        onEdit={onEdit}
                        onDelete={onDelete}
                    />
                )}
                ListEmptyComponent={
                    <EmptyState
                        icon="git-branch-outline"
                        title="Nenhuma cobertura registrada"
                        subtitle={`Registre coberturas ou inseminações para calcular automaticamente o parto em ${gestationDays} dias.`}
                        actionLabel="Registrar cobertura"
                        onAction={() => {
                            resetForm();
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
                        itemLabel={totalCount === 1 ? "registro" : "registros"}
                    />
                }
            />

            <FloatButton
                iconName={"add"}
                onPress={() => {
                    resetForm();
                    setModalVisible(true);
                }}
            />

            <CustomModal
                modalVisible={modalVisible}
                setModalVisible={setModalVisible}
                modalTitle={!isEditing ? "Nova cobertura / inseminação" : "Editar registro"}
                onRequestClose={resetForm}
            >
                <Text style={appStyles.fieldLabel}>Data da cobertura / inseminação</Text>
                <RenderInputDate
                    icon={"calendar-clear-outline"}
                    placeholder={"Data da cobertura"}
                    value={formatDate(newInseminacao.dataInseminacao)}
                    editable={false}
                    onPress={() => setShowInseminacaoDate(true)}
                />

                <DatePickerToggle
                    show={showInseminacaoDate}
                    value={newInseminacao.dataInseminacao}
                    onChange={(date) =>
                        setNewInseminacao({ ...newInseminacao, dataInseminacao: date })
                    }
                    onClose={() => setShowInseminacaoDate(false)}
                />

                <Text style={appStyles.fieldLabel}>
                    Previsão automática do parto ({gestationDays} dias)
                </Text>
                <RenderInput
                    icon={"sparkles-outline"}
                    placeholder={"Previsão do parto"}
                    value={getBirthEstimate(
                        newInseminacao.dataInseminacao,
                        true,
                        currentAnimal?.especie || "bovino",
                        currentAnimal?.gestacaoDiasCustom
                    )}
                    editable={false}
                />

                <Text style={appStyles.fieldLabel}>Data da confirmação de prenhez</Text>
                <RenderInputDate
                    icon={"calendar-clear-outline"}
                    placeholder={"Data de confirmação"}
                    editable={false}
                    onPress={() => setShowDateConfirmationInseminacao(true)}
                    value={formatDate(newInseminacao.dataConfirmacao)}
                />

                <DatePickerToggle
                    value={newInseminacao.dataConfirmacao}
                    show={showDateConfirmationInseminacao}
                    onChange={(date) =>
                        setNewInseminacao({
                            ...newInseminacao,
                            dataConfirmacao: date,
                        })
                    }
                    onClose={() => setShowDateConfirmationInseminacao(false)}
                />

                <Text style={appStyles.fieldLabel}>Tipo de reprodução</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={newInseminacao.tipoInseminacao}
                        onValueChange={(tipo) =>
                            setNewInseminacao({ ...newInseminacao, tipoInseminacao: tipo })
                        }
                    >
                        <Picker.Item label="Monta natural" value="Monta natural" />
                        <Picker.Item label="Inseminação artificial" value="Inseminação artificial" />
                        <Picker.Item label="IATF" value="IATF" />
                        <Picker.Item
                            label="Transferência de embrião"
                            value="Transferência de embrião"
                        />
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Resultado</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={newInseminacao.resultado}
                        onValueChange={(resultado) =>
                            setNewInseminacao({ ...newInseminacao, resultado })
                        }
                    >
                        <Picker.Item label="Pendente" value="pendente" />
                        <Picker.Item label="Positiva (Prenha)" value="positiva" />
                        <Picker.Item label="Negativa" value="negativa" />
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>{speciesInfo.sireLabel} utilizado</Text>
                <RenderInput
                    icon={"paw-outline"}
                    placeholder={`Nome ou brinco do ${speciesInfo.sireLabel.toLowerCase()}`}
                    value={newInseminacao.reprodutorUsado}
                    setValue={(text) =>
                        setNewInseminacao({ ...newInseminacao, reprodutorUsado: text })
                    }
                />

                {!isEditing && Array.isArray(currentFarm?.estoque) && currentFarm.estoque.length > 0 ? (
                    <>
                        <Text style={appStyles.fieldLabel}>
                            Baixa automática no estoque reprodutivo (opcional)
                        </Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker
                                selectedValue={newInseminacao.itemEstoqueId || ""}
                                onValueChange={(itemEstoqueId) => {
                                    const chosen = currentFarm.estoque.find(
                                        (x) => x.id === itemEstoqueId
                                    );
                                    setNewInseminacao({
                                        ...newInseminacao,
                                        itemEstoqueId,
                                        reprodutorUsado:
                                            !newInseminacao.reprodutorUsado && chosen
                                                ? chosen.nome
                                                : newInseminacao.reprodutorUsado,
                                    });
                                }}
                            >
                                <Picker.Item label="Sem baixa automática" value="" />
                                {currentFarm.estoque.map((item) => (
                                    <Picker.Item
                                        key={item.id}
                                        label={`${item.nome} (${item.quantidade} ${item.unidade})`}
                                        value={item.id}
                                    />
                                ))}
                            </Picker>
                        </View>
                    </>
                ) : null}

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText={"Cancelar"}
                        onPress={() => {
                            setModalVisible(false);
                            resetForm();
                        }}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={!isEditing ? "Adicionar" : "Salvar"}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                        onPress={() => {
                            !isEditing ? onSubmitAdd() : onSubmitEdit();
                        }}
                    />
                </View>
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    speciesBanner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
    },
    speciesBannerTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    speciesBannerSub: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkSecondary,
        marginTop: 2,
    },
});
