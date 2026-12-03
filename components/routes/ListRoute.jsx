import { View, Text, FlatList, RefreshControl } from "react-native";
import { useState, useMemo, useCallback } from "react";
import { useRouter } from "expo-router";
import AnimalModal from "../AnimalModal";
import AnimalDetailModal from "../AnimalDetailModal";
import AnimalCard from "../cards/AnimalCard";
import FloatButton from "../FloatButton";
import SearchFilterBar from "../ui/SearchFilterBar";
import EmptyState from "../ui/EmptyState";
import PaginationFooter from "../ui/PaginationFooter";
import SkeletonList from "../ui/SkeletonCard";
import CustomModal from "../CustomModal";
import RenderInput from "../RenderInput";
import RenderInputDate from "../RenderInputDate";
import DatePickerToggle from "../DatePickerToggle";
import CustomButton from "../CustomButton";
import { StaggeredItem } from "../ui/PageTransition";
import { usePagination } from "../../hooks/usePagination";
import { useAuth } from "@/contexts/AuthContext";
import { accountRef, updateAccount, appendEntities, readAccount } from "@/src/offline/runtimeSync";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import {
    checkFormAnimal,
    checkNumericValues,
    formatDate,
    parseAnimalToSubmit,
    toIsoDate,
    transformToDate,
    getSpeciesInfo,
    resolveFarmCriadouroInfo,
} from "../../functions/app";
import { appStyles, palette } from "../../styles/app";

function createInitialAnimalForm(
    farmId,
    defaultSpecies = "bovino",
    defaultLocation = "Pasto Geral"
) {
    return {
        farmId,
        id: "",
        especie: defaultSpecies || "bovino",
        sexo: "F",
        fase: "cria",
        pasto: defaultLocation || "Pasto Geral",
        sisbov: "",
        brinco: "",
        raca: "",
        nome: "",
        dataNacimento: new Date(),
        peso: "",
        pesoNascimento: "",
        pesoDesmama: "",
        desmamado: false,
        pesagens: [],
        obs: "",
        gestacaoDiasCustom: "",
        cio: false,
        dataCio: new Date(),
        prenha: false,
        dataPrenha: new Date(),
        inseminacao: [],
    };
}

export default function ListRoute({
    filteredAnimals,
    setFilteredAnimals,
    farmId,
    farm,
    onFarmUpdated,
    refreshing = false,
    onRefresh,
}) {
    const { user } = useAuth();
    const router = useRouter();
    const criadouroInfo = useMemo(() => resolveFarmCriadouroInfo(farm), [farm]);
    const defaultSpecies = farm?.especiePadrao || criadouroInfo.defaultSpecies || "bovino";
    const [modalVisible, setModalVisible] = useState(false);
    const [newAnimal, setNewAnimal] = useState(() =>
        createInitialAnimalForm(farmId, defaultSpecies, criadouroInfo.defaultLocation)
    );
    const [isEditing, setIsEditing] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [activeFilter, setActiveFilter] = useState("todos");

    // Modal rápido de Pesagem (GMD)
    const [weighModalVisible, setWeighModalVisible] = useState(false);
    const [weighTarget, setWeighTarget] = useState(null);
    const [weighValue, setWeighValue] = useState("");
    const [weighDate, setWeighDate] = useState(new Date());
    const [showWeighDatePicker, setShowWeighDatePicker] = useState(false);

    // Modal rápido de Movimentação Interna
    const [moveModalVisible, setMoveModalVisible] = useState(false);
    const [moveTarget, setMoveTarget] = useState(null);
    const [moveDestino, setMoveDestino] = useState("");
    const [moveMotivo, setMoveMotivo] = useState("Manejo de pastagem");

    // Modal de Consulta / Evolução de Peso do Animal
    const [detailAnimal, setDetailAnimal] = useState(null);

    const activeAnimals = useMemo(
        () => filteredAnimals.filter((a) => a.status !== "obito"),
        [filteredAnimals]
    );

    const filterChips = useMemo(() => {
        const total = activeAnimals.length;
        const cria = activeAnimals.filter((a) => (a.fase || "cria") === "cria").length;
        const recria = activeAnimals.filter((a) => a.fase === "recria").length;
        const engorda = activeAnimals.filter((a) => a.fase === "engorda").length;
        const femeas = activeAnimals.filter((a) => a.sexo !== "M").length;
        const machos = total - femeas;
        const prenhas = activeAnimals.filter((a) => a.sexo !== "M" && a.prenha).length;
        const cio = activeAnimals.filter((a) => a.sexo !== "M" && a.cio).length;

        const baseChips = [
            { id: "todos", label: "Todos", count: total },
            { id: "fase:cria", label: criadouroInfo.phaseLabels.cria, count: cria },
            { id: "fase:recria", label: criadouroInfo.phaseLabels.recria, count: recria },
            { id: "fase:engorda", label: criadouroInfo.phaseLabels.engorda, count: engorda },
            { id: "femeas", label: "Fêmeas", count: femeas },
            { id: "machos", label: "Machos", count: machos },
            { id: "prenhas", label: "Prenhas", count: prenhas },
            { id: "cio", label: "Em Cio", count: cio },
        ];

        const speciesCounts = activeAnimals.reduce((acc, a) => {
            const key = a.especie || "bovino";
            acc[key] = (acc[key] || 0) + 1;
            return acc;
        }, {});

        const speciesKeys = Object.keys(speciesCounts);
        if (speciesKeys.length > 1) {
            for (const spKey of speciesKeys) {
                const info = getSpeciesInfo(spKey);
                baseChips.push({
                    id: `sp:${spKey}`,
                    label: info.label.split(" ")[0],
                    count: speciesCounts[spKey],
                });
            }
        }

        return baseChips;
    }, [activeAnimals, criadouroInfo]);

    const displayedAnimals = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return activeAnimals.filter((animal) => {
            if (activeFilter.startsWith("fase:")) {
                const targetFase = activeFilter.slice(5);
                if ((animal.fase || "cria") !== targetFase) return false;
            }
            if (activeFilter === "femeas" && animal.sexo === "M") return false;
            if (activeFilter === "machos" && animal.sexo !== "M") return false;
            if (activeFilter === "prenhas" && !(animal.sexo !== "M" && animal.prenha)) return false;
            if (activeFilter === "cio" && !(animal.sexo !== "M" && animal.cio)) return false;
            if (activeFilter.startsWith("sp:")) {
                const targetSp = activeFilter.slice(3);
                if ((animal.especie || "bovino") !== targetSp) return false;
            }

            if (!q) return true;
            const speciesLabel = getSpeciesInfo(animal.especie).label.toLowerCase();
            return (
                (animal.nome || "").toLowerCase().includes(q) ||
                (animal.brinco || "").toLowerCase().includes(q) ||
                (animal.sisbov || "").toLowerCase().includes(q) ||
                (animal.pasto || "").toLowerCase().includes(q) ||
                (animal.raca || "").toLowerCase().includes(q) ||
                speciesLabel.includes(q)
            );
        });
    }, [activeAnimals, searchQuery, activeFilter]);

    const {
        visibleItems,
        hasMore,
        isLoadingMore,
        showingCount,
        totalCount,
        loadMore,
    } = usePagination(displayedAnimals, {
        pageSize: 12,
        resetKey: `${searchQuery}|${activeFilter}`,
    });

    function clearForm() {
        setNewAnimal(
            createInitialAnimalForm(
                farmId,
                defaultSpecies,
                criadouroInfo.defaultLocation
            )
        );
        setIsEditing(false);
    }

    function onAdd() {
        clearForm();
        setModalVisible(true);
    }

    async function onSubmitAdd() {
        if (!user) return;
        if (!checkFormAnimal(newAnimal)) return;

        setIsSubmitting(true);
        try {
            const animalToSubmit = {
                ...parseAnimalToSubmit(newAnimal),
                id: v4(),
                farmId,
            };

            const userDoc = accountRef(user.uid);
            await updateAccount(userDoc, {
                animais: appendEntities(animalToSubmit),
                atualizadoEm: new Date(),
            });

            setFilteredAnimals((prev) => [animalToSubmit, ...prev]);
            setModalVisible(false);
            clearForm();
        } catch (error) {
            console.error(error);
            AlertMessage(`Erro ao adicionar animal: ${error.message}`);
        } finally {
            setIsSubmitting(false);
        }
    }

    const onEdit = useCallback((animal) => {
        const parsedAnimal = {
            ...animal,
            especie: animal.especie || "bovino",
            sexo: animal.sexo === "M" ? "M" : "F",
            fase: animal.fase || "cria",
            pasto: animal.pasto || "Pasto Geral",
            sisbov: animal.sisbov || "",
            brinco: animal.brinco || "",
            raca: animal.raca || "",
            pesoNascimento: animal.pesoNascimento ? String(animal.pesoNascimento).replace(".", ",") : "",
            pesoDesmama: animal.pesoDesmama ? String(animal.pesoDesmama).replace(".", ",") : "",
            desmamado: Boolean(animal.desmamado),
            pesagens: Array.isArray(animal.pesagens) ? animal.pesagens : [],
            gestacaoDiasCustom: animal.gestacaoDiasCustom
                ? String(animal.gestacaoDiasCustom)
                : "",
            peso:
                animal.peso !== undefined && animal.peso !== null
                    ? String(animal.peso).replace(".", ",")
                    : "",
            dataNacimento: transformToDate(animal.dataNacimento) || new Date(),
            dataCio: transformToDate(animal.dataCio) || new Date(),
            dataPrenha: transformToDate(animal.dataPrenha) || new Date(),
            inseminacao: Array.isArray(animal.inseminacao) ? animal.inseminacao : [],
        };

        setNewAnimal(parsedAnimal);
        setIsEditing(true);
        setModalVisible(true);
    }, []);

    async function onSubmitEdit() {
        if (!user) return;
        if (!checkFormAnimal(newAnimal)) return;

        setIsSubmitting(true);
        try {
            const animalToSubmit = parseAnimalToSubmit(newAnimal);
            const userDoc = accountRef(user.uid);

            const userSnapshot = await readAccount(userDoc);
            const allAnimals = userSnapshot.data()?.animais || [];
            const updatedAllAnimals = allAnimals.map((animal) =>
                animal.id === animalToSubmit.id ? animalToSubmit : animal
            );

            await updateAccount(userDoc, {
                animais: updatedAllAnimals,
                atualizadoEm: new Date(),
            });

            setFilteredAnimals((prev) =>
                prev.map((animal) => (animal.id === animalToSubmit.id ? animalToSubmit : animal))
            );
            setModalVisible(false);
            clearForm();
        } catch (error) {
            console.error(error);
            AlertMessage(`Erro ao editar animal: ${error.message}`);
        } finally {
            setIsSubmitting(false);
        }
    }

    const onDelete = useCallback(
        (id) => {
            const target = filteredAnimals.find((a) => a.id === id);
            ConfirmAction(
                "Excluir animal",
                `Tem certeza que deseja excluir "${target?.nome || "este animal"}" e todo o seu histórico?`,
                async () => {
                    if (!user) return;
                    setIsSubmitting(true);
                    try {
                        const userDoc = accountRef(user.uid);
                        const userSnapshot = await readAccount(userDoc);
                        const allAnimals = userSnapshot.data()?.animais || [];
                        const updatedAllAnimals = allAnimals.filter((animal) => animal.id !== id);

                        await updateAccount(userDoc, {
                            animais: updatedAllAnimals,
                            atualizadoEm: new Date(),
                        });

                        setFilteredAnimals((prev) => prev.filter((animal) => animal.id !== id));
                    } catch (error) {
                        console.error(error);
                        AlertMessage(`Erro ao excluir animal: ${error.message}`);
                    } finally {
                        setIsSubmitting(false);
                    }
                }
            );
        },
        [filteredAnimals, user, setFilteredAnimals]
    );

    const onQuickWeigh = useCallback((animal) => {
        setWeighTarget(animal);
        setWeighValue(animal.peso ? String(animal.peso).replace(".", ",") : "");
        setWeighDate(new Date());
        setWeighModalVisible(true);
    }, []);

    async function handleSaveWeighing() {
        if (!user || !weighTarget) return;
        const pesoNum = checkNumericValues(weighValue, true);
        if (pesoNum <= 0) {
            AlertMessage("Informe um peso válido maior que zero");
            return;
        }

        setIsSubmitting(true);
        try {
            const entry = {
                id: v4(),
                data: toIsoDate(weighDate),
                pesoKg: pesoNum,
            };

            const existingPesagens = Array.isArray(weighTarget.pesagens)
                ? weighTarget.pesagens
                : weighTarget.peso > 0
                  ? [{ id: "init", data: toIsoDate(weighTarget.dataNacimento) || toIsoDate(new Date()), pesoKg: checkNumericValues(weighTarget.peso, true) }]
                  : [];

            const updatedAnimal = {
                ...weighTarget,
                peso: pesoNum,
                pesagens: [...existingPesagens, entry],
            };

            const userDoc = accountRef(user.uid);
            const userSnap = await readAccount(userDoc);
            const allAnimals = userSnap.data()?.animais || [];
            const updatedAllAnimals = allAnimals.map((a) =>
                a.id === updatedAnimal.id ? updatedAnimal : a
            );

            await updateAccount(userDoc, {
                animais: updatedAllAnimals,
                atualizadoEm: new Date(),
            });

            setFilteredAnimals((prev) =>
                prev.map((a) => (a.id === updatedAnimal.id ? updatedAnimal : a))
            );
            setWeighModalVisible(false);
            setWeighTarget(null);
        } catch (error) {
            AlertMessage(`Erro ao registrar pesagem: ${error.message}`);
        } finally {
            setIsSubmitting(false);
        }
    }

    const onQuickMove = useCallback((animal) => {
        setMoveTarget(animal);
        setMoveDestino("");
        setMoveMotivo("Manejo de pastagem");
        setMoveModalVisible(true);
    }, []);

    async function handleSaveMovement() {
        if (!user || !moveTarget) return;
        if (!moveDestino.trim()) {
            AlertMessage("Informe o pasto/piquete/lote de destino");
            return;
        }

        setIsSubmitting(true);
        try {
            const origem = moveTarget.pasto || "Pasto Geral";
            const destino = moveDestino.trim();
            const movement = {
                id: v4(),
                animalId: moveTarget.id,
                animalNome: moveTarget.nome,
                animalBrinco: moveTarget.brinco || "",
                animalSisbov: moveTarget.sisbov || "",
                origem,
                destino,
                motivo: moveMotivo.trim() || "Manejo interno",
                data: toIsoDate(new Date()),
            };

            const userDoc = accountRef(user.uid);
            const userSnap = await readAccount(userDoc);
            const data = userSnap.data() || {};

            const updatedAllAnimals = (data.animais || []).map((a) =>
                a.id === moveTarget.id ? { ...a, pasto: destino } : a
            );

            const updatedFarms = (data.fazendas || []).map((f) =>
                f.id === farmId
                    ? { ...f, movimentacoes: [movement, ...(f.movimentacoes || [])] }
                    : f
            );

            await updateAccount(userDoc, {
                animais: updatedAllAnimals,
                fazendas: updatedFarms,
                atualizadoEm: new Date(),
            });

            setFilteredAnimals((prev) =>
                prev.map((a) => (a.id === moveTarget.id ? { ...a, pasto: destino } : a))
            );
            const updatedCurrentFarm = updatedFarms.find((f) => f.id === farmId);
            if (updatedCurrentFarm && onFarmUpdated) {
                onFarmUpdated(updatedCurrentFarm);
            }
            setMoveModalVisible(false);
            setMoveTarget(null);
        } catch (error) {
            AlertMessage(`Erro ao movimentar animal: ${error.message}`);
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleUpdateAnimalRecord(updatedAnimal) {
        if (!user || !updatedAnimal?.id) return false;
        try {
            const userDoc = accountRef(user.uid);
            const userSnap = await readAccount(userDoc);
            const allAnimals = userSnap.data()?.animais || [];
            const nextAll = allAnimals.map((a) =>
                a.id === updatedAnimal.id ? updatedAnimal : a
            );

            await updateAccount(userDoc, {
                animais: nextAll,
                atualizadoEm: new Date(),
            });

            setFilteredAnimals((prev) =>
                prev.map((a) => (a.id === updatedAnimal.id ? updatedAnimal : a))
            );
            setDetailAnimal(updatedAnimal);
            return true;
        } catch (err) {
            AlertMessage(`Erro ao atualizar prontuário: ${err.message}`);
            return false;
        }
    }

    const onOpenReproduction = useCallback(
        (animalId) => {
            router.push(`/inseminacao/${animalId}`);
        },
        [router]
    );

    if (isSubmitting) {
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
                    filteredAnimals.length > 0 ? (
                        <SearchFilterBar
                            searchQuery={searchQuery}
                            onSearchChange={setSearchQuery}
                            placeholder={`Buscar nome, raça, identificação ou ${criadouroInfo.locationPlaceholder.split("/")[0].trim().toLowerCase()}...`}
                            chips={filterChips}
                            activeChip={activeFilter}
                            onChipSelect={setActiveFilter}
                        />
                    ) : null
                }
                renderItem={({ item, index }) => (
                    <StaggeredItem index={index}>
                        <AnimalCard
                            animal={item}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onOpenReproduction={onOpenReproduction}
                            onQuickWeigh={onQuickWeigh}
                            onQuickMove={onQuickMove}
                            onInspect={setDetailAnimal}
                        />
                    </StaggeredItem>
                )}
                ListEmptyComponent={
                    <EmptyState
                        icon={criadouroInfo.icon || "paw-outline"}
                        title={
                            searchQuery || activeFilter !== "todos"
                                ? `Nenhum ${criadouroInfo.animalNoun.toLowerCase()} neste filtro`
                                : `Nenhum ${criadouroInfo.animalNoun.toLowerCase()} cadastrado`
                        }
                        subtitle={
                            searchQuery || activeFilter !== "todos"
                                ? "Limpe a busca ou troque o filtro para visualizar o plantel."
                                : `Cadastre seus animais de ${criadouroInfo.label} com foto, raça e prontuário completo.`
                        }
                        actionLabel={
                            searchQuery || activeFilter !== "todos"
                                ? undefined
                                : `Cadastrar primeiro ${criadouroInfo.animalNoun.toLowerCase()}`
                        }
                        onAction={onAdd}
                    />
                }
                ListFooterComponent={
                    <PaginationFooter
                        showingCount={showingCount}
                        totalCount={totalCount}
                        hasMore={hasMore}
                        isLoadingMore={isLoadingMore}
                        onLoadMore={loadMore}
                        itemLabel={totalCount === 1 ? "animal" : "animais"}
                    />
                }
            />

            <FloatButton onPress={onAdd} iconName={"add"} />

            <AnimalModal
                modalVisible={modalVisible}
                setModalVisible={setModalVisible}
                animal={newAnimal}
                setAnimal={setNewAnimal}
                farm={farm}
                isEditing={isEditing}
                titleSubmitButton={isEditing ? "Salvar" : "Adicionar"}
                onSubmit={() => {
                    if (isEditing) {
                        onSubmitEdit();
                    } else {
                        onSubmitAdd();
                    }
                }}
                onPressCancel={clearForm}
            />

            {/* Modal Rápido de Pesagem (GMD) */}
            <CustomModal
                modalVisible={weighModalVisible}
                setModalVisible={setWeighModalVisible}
                modalTitle={`Nova Pesagem • ${weighTarget?.nome || ""}`}
                onRequestClose={() => setWeighTarget(null)}
            >
                <Text style={appStyles.fieldLabel}>Novo peso (kg)</Text>
                <RenderInput
                    icon="barbell-outline"
                    placeholder="Ex: 495,5"
                    value={weighValue}
                    setValue={setWeighValue}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Data da pesagem</Text>
                <RenderInputDate
                    icon="calendar-clear-outline"
                    placeholder="Data da pesagem"
                    value={formatDate(weighDate)}
                    onPress={() => setShowWeighDatePicker(true)}
                />
                <DatePickerToggle
                    show={showWeighDatePicker}
                    value={weighDate}
                    onChange={(d) => setWeighDate(d)}
                    onClose={() => setShowWeighDatePicker(false)}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setWeighModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText="Salvar pesagem"
                        onPress={handleSaveWeighing}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* Modal Rápido de Movimentação Interna */}
            <CustomModal
                modalVisible={moveModalVisible}
                setModalVisible={setMoveModalVisible}
                modalTitle={`Movimentar • ${moveTarget?.nome || ""}`}
                onRequestClose={() => setMoveTarget(null)}
            >
                <Text style={appStyles.fieldLabel}>Pasto / Lote de origem</Text>
                <RenderInput
                    icon="location-outline"
                    value={moveTarget?.pasto || "Pasto Geral"}
                    editable={false}
                />

                <Text style={appStyles.fieldLabel}>Pasto / Piquete / Lote de destino</Text>
                <RenderInput
                    icon="map-outline"
                    placeholder="Ex: Pasto 03 - Mombaça ou Confinamento A"
                    value={moveDestino}
                    setValue={setMoveDestino}
                />

                <Text style={appStyles.fieldLabel}>Motivo da movimentação</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Ex: Troca de lote, apartação, desmama, engorda..."
                    value={moveMotivo}
                    setValue={setMoveMotivo}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setMoveModalVisible(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText="Confirmar troca"
                        onPress={handleSaveMovement}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>
            {/* Modal de Prontuário, Histórico de Vida, Análise IA e Evolução de Peso */}
            <AnimalDetailModal
                animal={detailAnimal}
                visible={Boolean(detailAnimal)}
                onClose={() => setDetailAnimal(null)}
                farmNotes={farm?.observacoesCampo || []}
                farmName={farm?.nome}
                farm={farm}
                onQuickWeigh={onQuickWeigh}
                onUpdateAnimal={handleUpdateAnimalRecord}
            />
        </View>
    );
}
