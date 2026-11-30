import {
    View,
    Text,
    FlatList,
    RefreshControl,
    StyleSheet,
    ScrollView,
    Image,
    TouchableOpacity,
    useWindowDimensions,
} from "react-native";
import { useRouter, useNavigation } from "expo-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import FloatButton from "../components/FloatButton";
import CustomModal from "../components/CustomModal";
import RenderInput from "../components/RenderInput";
import CustomButton from "../components/CustomButton";
import FarmCard from "../components/cards/FarmCard";
import SkeletonList from "../components/ui/SkeletonCard";
import EmptyState from "../components/ui/EmptyState";
import SearchFilterBar from "../components/ui/SearchFilterBar";
import PaginationFooter from "../components/ui/PaginationFooter";
import AnimatedPressable from "../components/ui/AnimatedPressable";
import CreationChartsPanel from "../components/ui/CreationChartsPanel";
import MarketWeatherBar from "../components/ui/MarketWeatherBar";
import { PageTransition, StaggeredItem } from "../components/ui/PageTransition";
import { lookupViaCep, formatCep } from "../src/services/externalApis";
import { usePagination } from "../hooks/usePagination";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import { doc, getDoc, setDoc, updateDoc, arrayUnion } from "firebase/firestore";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { AlertMessage, ConfirmAction } from "@/functions/Alert";
import { appStyles, palette, radius, shadows, spacing } from "../styles/app";
import {
    checkFormFarm,
    CRIADOURO_TIPOS,
    getCriadouroTipoInfo,
    SPECIES_LIST,
} from "@/functions/app";

function getDynamicGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Bom dia";
    if (hour < 18) return "Boa tarde";
    return "Boa noite";
}

function getUserInitials(name, email) {
    const source = (name || email || "FC").trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
}

function getAuthProviderLabel(user) {
    const providerId = user?.providerData?.[0]?.providerId || "";
    if (providerId.includes("google")) return "Google";
    if (providerId.includes("facebook")) return "Facebook";
    return "E-mail e senha";
}

const RURAL_TYPES = new Set([
    "fazenda",
    "bubalinocultura",
    "haras",
    "suinocultura",
    "capril_ovino",
    "misto",
]);

export default function Index() {
    const router = useRouter();
    const navigation = useNavigation();
    const { user, loading } = useAuth();
    const { width } = useWindowDimensions();
    const isDesktop = width >= 768;

    const [modalVisible, setModalVisible] = useState(false);
    const [newFarmName, setNewFarmName] = useState("");
    const [newFarmOwner, setNewFarmOwner] = useState("");
    const [newFarmCep, setNewFarmCep] = useState("");
    const [cepLoading, setCepLoading] = useState(false);
    const [newFarmAddress, setNewFarmAddress] = useState("");
    const [newFarmEmail, setNewFarmEmail] = useState("");
    const [newFarmPhone, setNewFarmPhone] = useState("");
    const [newFarmAreaHa, setNewFarmAreaHa] = useState("");
    const [newFarmPrecoArroba, setNewFarmPrecoArroba] = useState("320");
    const [newFarmTipo, setNewFarmTipo] = useState("fazenda");
    const [newFarmEspecie, setNewFarmEspecie] = useState("bovino");

    const [userProfile, setUserProfile] = useState(null);
    const [farms, setFarms] = useState([]);
    const [animals, setAnimals] = useState([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedTipoFilter, setSelectedTipoFilter] = useState("todos");
    const [isEditing, setIsEditing] = useState(false);
    const [editFarmId, setEditFarmId] = useState("");
    const [dataLoading, setDataLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [submittingFarm, setSubmittingFarm] = useState(false);

    const ownerRef = useRef(null);
    const addressRef = useRef(null);
    const emailRef = useRef(null);
    const phoneRef = useRef(null);

    const fetchData = useCallback(
        async (isPullRefresh = false) => {
            if (!user) {
                setDataLoading(false);
                setRefreshing(false);
                return;
            }

            if (!isPullRefresh) setDataLoading(true);
            try {
                const userDoc = doc(db, "users", user.uid);
                const userSnapshot = await getDoc(userDoc);

                if (!userSnapshot.exists()) {
                    const initialProfile = {
                        nome: user.displayName || "",
                        email: user.email || "",
                        fazendas: [],
                        animais: [],
                        criadoEm: new Date(),
                        atualizadoEm: new Date(),
                    };
                    await setDoc(userDoc, initialProfile);

                    setUserProfile(initialProfile);
                    setFarms([]);
                    setAnimals([]);
                    return;
                }

                const userData = userSnapshot.data();
                setUserProfile(userData);
                setFarms(userData?.fazendas || []);
                setAnimals(userData?.animais || []);
            } catch (error) {
                console.error("Erro ao carregar criadouros:", error);
                AlertMessage(`Erro ao carregar dados: ${error.message}`);
            } finally {
                setDataLoading(false);
                setRefreshing(false);
            }
        },
        [user]
    );

    useEffect(() => {
        navigation.setOptions({
            title: "Painel do Criador",
            headerShown: true,
        });
        fetchData();
    }, [user, navigation, fetchData]);

    const displayName = useMemo(() => {
        const raw =
            userProfile?.nome ||
            user?.displayName ||
            (user?.email ? user.email.split("@")[0] : "Criador");
        return raw.trim() || "Criador";
    }, [userProfile?.nome, user?.displayName, user?.email]);

    const firstName = useMemo(() => displayName.split(/\s+/)[0] || displayName, [displayName]);
    const initials = useMemo(
        () => getUserInitials(displayName, user?.email),
        [displayName, user?.email]
    );
    const authProviderLabel = useMemo(() => getAuthProviderLabel(user), [user]);

    const activeAnimals = useMemo(
        () => animals.filter((a) => a.status !== "obito"),
        [animals]
    );

    const dashboardMetrics = useMemo(() => {
        const prenhas = activeAnimals.filter((a) => a.sexo !== "M" && a.prenha).length;
        const speciesSet = new Set(activeAnimals.map((a) => a.especie || "bovino"));
        let lotesAnimaisTotal = 0;
        farms.forEach((f) => {
            if (f.especiePadrao) speciesSet.add(f.especiePadrao);
            (f.lotesAnimais || []).forEach((l) => {
                if (l.status !== "encerrado") {
                    lotesAnimaisTotal += Number(l.quantidade) || 0;
                    if (l.especie) speciesSet.add(l.especie);
                }
            });
        });
        return {
            criadouros: farms.length,
            ativos: activeAnimals.length + lotesAnimaisTotal,
            prenhas,
            especies: speciesSet.size,
        };
    }, [farms, activeAnimals]);

    const animalCountByFarm = useMemo(() => {
        const counts = activeAnimals.reduce((acc, animal) => {
            if (animal.farmId) {
                acc[animal.farmId] = (acc[animal.farmId] || 0) + 1;
            }
            return acc;
        }, {});
        farms.forEach((f) => {
            const batchSum = (f.lotesAnimais || [])
                .filter((l) => l.status !== "encerrado")
                .reduce((acc, l) => acc + (Number(l.quantidade) || 0), 0);
            if (batchSum > 0) {
                counts[f.id] = (counts[f.id] || 0) + batchSum;
            }
        });
        return counts;
    }, [activeAnimals, farms]);

    const tipoFilterChips = useMemo(() => {
        const counts = farms.reduce((acc, f) => {
            const t = f.tipoCriadouro || "fazenda";
            acc[t] = (acc[t] || 0) + 1;
            return acc;
        }, {});

        const chips = [{ id: "todos", label: "Todos", count: farms.length }];
        CRIADOURO_TIPOS.forEach((tipo) => {
            if (counts[tipo.id]) {
                chips.push({
                    id: tipo.id,
                    label: tipo.shortLabel,
                    count: counts[tipo.id],
                });
            }
        });
        return chips;
    }, [farms]);

    const filteredFarms = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return farms.filter((f) => {
            const farmTipo = f.tipoCriadouro || "fazenda";
            if (selectedTipoFilter !== "todos" && farmTipo !== selectedTipoFilter) {
                return false;
            }
            if (!q) return true;
            const tipoInfo = getCriadouroTipoInfo(farmTipo);
            return (
                (f.nome || "").toLowerCase().includes(q) ||
                (f.proprietario || "").toLowerCase().includes(q) ||
                (f.endereco || "").toLowerCase().includes(q) ||
                tipoInfo.label.toLowerCase().includes(q)
            );
        });
    }, [farms, searchQuery, selectedTipoFilter]);

    const {
        visibleItems,
        hasMore,
        isLoadingMore,
        showingCount,
        totalCount,
        loadMore,
    } = usePagination(filteredFarms, {
        pageSize: 10,
        resetKey: `${searchQuery}|${selectedTipoFilter}`,
    });

    function clearForm(presetTipo = "fazenda") {
        const tipoInfo = getCriadouroTipoInfo(presetTipo);
        setNewFarmName("");
        setNewFarmOwner(displayName !== "Criador" ? displayName : "");
        setNewFarmCep("");
        setNewFarmAddress("");
        setNewFarmEmail(user?.email || "");
        setNewFarmPhone("");
        setNewFarmAreaHa("");
        setNewFarmPrecoArroba("320");
        setNewFarmTipo(tipoInfo.id);
        setNewFarmEspecie(tipoInfo.defaultSpecies);
        setEditFarmId("");
        setIsEditing(false);
    }

    function openNewCriadouroModal(presetTipoId = "canil") {
        clearForm(presetTipoId);
        setModalVisible(true);
    }

    async function handleLookupFarmCep(cepInput) {
        const raw = cepInput ?? newFarmCep;
        setCepLoading(true);
        try {
            const addr = await lookupViaCep(raw);
            setNewFarmCep(addr.cep);
            setNewFarmAddress(addr.formatted);
        } catch (err) {
            AlertMessage(err.message, "Consulta ViaCEP");
        } finally {
            setCepLoading(false);
        }
    }

    async function onHandleAddFarm() {
        if (!user || submittingFarm) return;
        try {
            const areaHa = parseFloat(String(newFarmAreaHa || "0").replace(",", ".")) || 0;
            const precoArroba =
                parseFloat(String(newFarmPrecoArroba || "320").replace(",", ".")) || 320;
            const newFarm = {
                id: v4(),
                nome: newFarmName.trim(),
                proprietario: newFarmOwner.trim(),
                endereco: newFarmAddress.trim(),
                email: newFarmEmail.trim(),
                telefone: newFarmPhone.trim(),
                tipoCriadouro: newFarmTipo || "fazenda",
                especiePadrao: newFarmEspecie || "bovino",
                areaHa,
                precoArroba,
                rendimentoCarcacaPct: 50,
                movimentacoes: [],
                custos: [],
            };

            if (!checkFormFarm(newFarm)) return;

            setSubmittingFarm(true);
            const userDoc = doc(db, "users", user.uid);
            await updateDoc(userDoc, {
                fazendas: arrayUnion(newFarm),
                atualizadoEm: new Date(),
            });

            setFarms((prev) => [newFarm, ...prev]);
            setModalVisible(false);
            clearForm();
        } catch (error) {
            console.error(error);
            AlertMessage(`Erro ao adicionar criadouro\n${error.message}`);
        } finally {
            setSubmittingFarm(false);
        }
    }

    const onEdit = useCallback((farm) => {
        const tipoInfo = getCriadouroTipoInfo(farm.tipoCriadouro);
        setIsEditing(true);
        setModalVisible(true);
        setEditFarmId(farm.id);
        setNewFarmName(farm.nome || "");
        setNewFarmOwner(farm.proprietario || "");
        setNewFarmAddress(farm.endereco || "");
        setNewFarmEmail(farm.email || "");
        setNewFarmPhone(farm.telefone || "");
        setNewFarmAreaHa(farm.areaHa ? String(farm.areaHa) : "");
        setNewFarmPrecoArroba(farm.precoArroba ? String(farm.precoArroba) : "320");
        setNewFarmTipo(tipoInfo.id);
        setNewFarmEspecie(farm.especiePadrao || tipoInfo.defaultSpecies);
    }, []);

    async function onHandleEditFarm() {
        if (!user || submittingFarm) return;
        try {
            const existing = farms.find((f) => f.id === editFarmId) || {};
            const areaHa = parseFloat(String(newFarmAreaHa || "0").replace(",", ".")) || 0;
            const precoArroba =
                parseFloat(String(newFarmPrecoArroba || "320").replace(",", ".")) || 320;
            const farmEdit = {
                ...existing,
                id: editFarmId,
                nome: newFarmName.trim(),
                proprietario: newFarmOwner.trim(),
                endereco: newFarmAddress.trim(),
                email: newFarmEmail.trim(),
                telefone: newFarmPhone.trim(),
                tipoCriadouro: newFarmTipo || "fazenda",
                especiePadrao: newFarmEspecie || "bovino",
                areaHa,
                precoArroba,
            };

            if (!checkFormFarm(farmEdit)) return;

            setSubmittingFarm(true);
            const updatedFarms = farms.map((farm) =>
                farm.id === editFarmId ? farmEdit : farm
            );

            const userDoc = doc(db, "users", user.uid);
            await updateDoc(userDoc, {
                fazendas: updatedFarms,
                atualizadoEm: new Date(),
            });

            setFarms(updatedFarms);
            setIsEditing(false);
            setModalVisible(false);
            clearForm();
        } catch (error) {
            AlertMessage(`Erro ao editar criadouro\n${error.message}`);
        } finally {
            setSubmittingFarm(false);
        }
    }

    const onDelete = useCallback(
        (farmId) => {
            const target = farms.find((f) => f.id === farmId);
            ConfirmAction(
                "Excluir criadouro",
                `Tem certeza que deseja excluir "${target?.nome || "este criadouro"}" e TODOS os animais vinculados a ele? Esta ação não pode ser desfeita.`,
                async () => {
                    if (!user) return;
                    setDataLoading(true);
                    try {
                        const userDoc = doc(db, "users", user.uid);
                        const userSnapshot = await getDoc(userDoc);
                        const currentData = userSnapshot.data() || {};

                        const updatedFarms = (currentData.fazendas || farms).filter(
                            (farm) => farm.id !== farmId
                        );
                        const updatedAnimals = (currentData.animais || animals).filter(
                            (animal) => animal.farmId !== farmId
                        );

                        await updateDoc(userDoc, {
                            fazendas: updatedFarms,
                            animais: updatedAnimals,
                            atualizadoEm: new Date(),
                        });

                        setFarms(updatedFarms);
                        setAnimals(updatedAnimals);
                    } catch (error) {
                        console.error(error);
                        AlertMessage(`Erro ao deletar criadouro\n${error.message}`);
                    } finally {
                        setDataLoading(false);
                    }
                }
            );
        },
        [farms, animals, user]
    );

    const onCardPress = useCallback(
        (id) => {
            router.push(`/animals/${id}`);
        },
        [router]
    );

    const selectedTipoInfo = getCriadouroTipoInfo(newFarmTipo);
    const showRuralFields = RURAL_TYPES.has(newFarmTipo);

    if (loading || dataLoading) {
        return (
            <View style={appStyles.container}>
                <View style={styles.responsiveWrap}>
                    <SkeletonList count={4} />
                </View>
            </View>
        );
    }

    return (
        <View style={appStyles.container}>
            <PageTransition style={styles.responsiveWrap} duration={300} distance={14}>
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
                    contentContainerStyle={{ paddingBottom: 96 }}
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
                            {/* PAINEL DO USUÁRIO */}
                            <View style={styles.profileBanner}>
                                <View style={styles.profileTopRow}>
                                    <View style={styles.avatarWrap}>
                                        {user?.photoURL ? (
                                            <Image
                                                source={{ uri: user.photoURL }}
                                                style={styles.avatarImage}
                                            />
                                        ) : (
                                            <Text style={styles.avatarInitials}>{initials}</Text>
                                        )}
                                    </View>

                                    <View style={styles.profileInfo}>
                                        <Text style={styles.greetingText}>
                                            {getDynamicGreeting()}, {firstName}!
                                        </Text>
                                        <Text style={styles.profileEmail} numberOfLines={1}>
                                            {user?.email || "Conta conectada"}
                                        </Text>
                                        <View style={styles.profileBadgesRow}>
                                            <View style={styles.providerPill}>
                                                <Ionicons
                                                    name="checkmark-circle"
                                                    size={13}
                                                    color="#A7F3D0"
                                                />
                                                <Text style={styles.providerPillText}>
                                                    {authProviderLabel}
                                                </Text>
                                            </View>
                                            <TouchableOpacity
                                                style={styles.lgpdMiniBtn}
                                                onPress={() => router.push("/privacy")}
                                                activeOpacity={0.8}
                                            >
                                                <Ionicons
                                                    name="shield-checkmark-outline"
                                                    size={13}
                                                    color={palette.inkInverse}
                                                />
                                                <Text style={styles.lgpdMiniText}>LGPD</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[
                                                    styles.lgpdMiniBtn,
                                                    { backgroundColor: "rgba(255,255,255,0.22)" },
                                                ]}
                                                onPress={() => router.push("/assistente")}
                                                activeOpacity={0.8}
                                            >
                                                <Ionicons
                                                    name="sparkles"
                                                    size={13}
                                                    color={palette.inkInverse}
                                                />
                                                <Text style={styles.lgpdMiniText}>IA & Vet</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </View>

                                {/* 4 KPIs CONSOLIDADOS DO CRIADOR */}
                                <View style={styles.kpiStrip}>
                                    <View style={styles.kpiBox}>
                                        <Text style={styles.kpiValue}>
                                            {dashboardMetrics.criadouros}
                                        </Text>
                                        <Text style={styles.kpiLabel}>Criadouros</Text>
                                    </View>
                                    <View style={styles.kpiDivider} />
                                    <View style={styles.kpiBox}>
                                        <Text style={styles.kpiValue}>
                                            {dashboardMetrics.ativos}
                                        </Text>
                                        <Text style={styles.kpiLabel}>Animais</Text>
                                    </View>
                                    <View style={styles.kpiDivider} />
                                    <View style={styles.kpiBox}>
                                        <Text style={styles.kpiValue}>
                                            {dashboardMetrics.prenhas}
                                        </Text>
                                        <Text style={styles.kpiLabel}>Prenhas</Text>
                                    </View>
                                    <View style={styles.kpiDivider} />
                                    <View style={styles.kpiBox}>
                                        <Text style={styles.kpiValue}>
                                            {dashboardMetrics.especies}
                                        </Text>
                                        <Text style={styles.kpiLabel}>Espécies</Text>
                                    </View>
                                </View>
                            </View>

                            {/* ATALHOS RÁPIDOS: BIBLIOTECA TÉCNICA & FERRAMENTAS DO CRIADOR */}
                            <View style={styles.toolsStrip}>
                                <View style={styles.toolsStripHeader}>
                                    <Ionicons
                                        name="construct-outline"
                                        size={16}
                                        color={palette.primaryDark}
                                    />
                                    <Text style={styles.toolsStripTitle}>
                                        Ferramentas Técnicas do Criador
                                    </Text>
                                </View>
                                <View style={styles.toolsRow}>
                                    {[
                                        {
                                            id: "assistente",
                                            label: "Assistente IA & Vet",
                                            icon: "chatbubbles-outline",
                                            route: "/assistente",
                                        },
                                        { id: "ems", label: "EMS Gatos", icon: "sparkles-outline" },
                                        {
                                            id: "normas",
                                            label: "Normas (Cães/Boi/Equino/Aves)",
                                            icon: "ribbon-outline",
                                        },
                                        { id: "coi", label: "Calc. COI", icon: "git-network-outline" },
                                        {
                                            id: "simulador",
                                            label: "Acasalamento",
                                            icon: "heart-half-outline",
                                        },
                                        {
                                            id: "ninhada",
                                            label: "Ninhadas",
                                            icon: "calendar-outline",
                                        },
                                    ].map((tool) => (
                                        <AnimatedPressable
                                            key={tool.id}
                                            style={styles.toolChip}
                                            onPress={() =>
                                                router.push(
                                                    tool.route || `/ferramentas?tab=${tool.id}`
                                                )
                                            }
                                            scaleTo={0.96}
                                            haptic
                                        >
                                            <Ionicons
                                                name={tool.icon}
                                                size={15}
                                                color={palette.primary}
                                            />
                                            <Text style={styles.toolChipText}>{tool.label}</Text>
                                        </AnimatedPressable>
                                    ))}
                                </View>
                            </View>

                            {/* MERCADO AGRO (@, MILHO, OVOS, LEITE) & CLIMA/ITU (CÂMBIO RECOLHIDO) */}
                            <MarketWeatherBar
                                city={farms[0]?.endereco || "São Paulo"}
                                customArrobaBrl={farms[0]?.precoArroba || 320}
                            />

                            {/* GRÁFICOS & PORCENTAGENS DA CRIAÇÃO (QUANDO HOUVER DADOS) */}
                            <CreationChartsPanel animals={animals} farms={farms} compact />

                            {/* ÁREA DE OPÇÕES: ADICIONAR NOVO CRIADOURO */}
                            <View style={styles.sectionBlock}>
                                <View style={styles.sectionHeader}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.sectionTitle}>
                                            Adicionar Novo Criadouro
                                        </Text>
                                        <Text style={styles.sectionSubtitle}>
                                            Galinhas, patos, coelhos, colmeias, cabras, cães, bovinos, búfalos e equinos
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.quickAddHeaderBtn}
                                        onPress={() => openNewCriadouroModal("canil")}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons
                                            name="add-circle-outline"
                                            size={16}
                                            color={palette.primary}
                                        />
                                        <Text style={styles.quickAddHeaderText}>Novo</Text>
                                    </TouchableOpacity>
                                </View>

                                {isDesktop ? (
                                    <View style={styles.criadouroOptionsGrid}>
                                        {CRIADOURO_TIPOS.map((tipo) => (
                                            <AnimatedPressable
                                                key={tipo.id}
                                                style={styles.criadouroOptionCardDesktop}
                                                onPress={() => openNewCriadouroModal(tipo.id)}
                                                scaleTo={0.96}
                                                haptic
                                            >
                                                <View
                                                    style={[
                                                        styles.optionIconBox,
                                                        { backgroundColor: tipo.accentBg },
                                                    ]}
                                                >
                                                    <Ionicons
                                                        name={tipo.icon}
                                                        size={20}
                                                        color={tipo.accentColor}
                                                    />
                                                </View>
                                                <Text
                                                    style={styles.optionTitle}
                                                    numberOfLines={1}
                                                >
                                                    {tipo.shortLabel}
                                                </Text>
                                                <Text
                                                    style={styles.optionSubtitle}
                                                    numberOfLines={2}
                                                >
                                                    {tipo.subtitle}
                                                </Text>
                                                <View
                                                    style={[
                                                        styles.optionCtaPill,
                                                        { backgroundColor: tipo.accentBg },
                                                    ]}
                                                >
                                                    <Ionicons
                                                        name="add"
                                                        size={13}
                                                        color={tipo.accentColor}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.optionCtaText,
                                                            { color: tipo.accentColor },
                                                        ]}
                                                    >
                                                        Criar
                                                    </Text>
                                                </View>
                                            </AnimatedPressable>
                                        ))}
                                    </View>
                                ) : (
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.criadouroOptionsRow}
                                    >
                                        {CRIADOURO_TIPOS.map((tipo) => (
                                            <AnimatedPressable
                                                key={tipo.id}
                                                style={styles.criadouroOptionCard}
                                                onPress={() => openNewCriadouroModal(tipo.id)}
                                                scaleTo={0.96}
                                                haptic
                                            >
                                                <View
                                                    style={[
                                                        styles.optionIconBox,
                                                        { backgroundColor: tipo.accentBg },
                                                    ]}
                                                >
                                                    <Ionicons
                                                        name={tipo.icon}
                                                        size={22}
                                                        color={tipo.accentColor}
                                                    />
                                                </View>
                                                <Text
                                                    style={styles.optionTitle}
                                                    numberOfLines={1}
                                                >
                                                    {tipo.shortLabel}
                                                </Text>
                                                <Text
                                                    style={styles.optionSubtitle}
                                                    numberOfLines={2}
                                                >
                                                    {tipo.subtitle}
                                                </Text>
                                                <View
                                                    style={[
                                                        styles.optionCtaPill,
                                                        { backgroundColor: tipo.accentBg },
                                                    ]}
                                                >
                                                    <Ionicons
                                                        name="add"
                                                        size={13}
                                                        color={tipo.accentColor}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.optionCtaText,
                                                            { color: tipo.accentColor },
                                                        ]}
                                                    >
                                                        Criar
                                                    </Text>
                                                </View>
                                            </AnimatedPressable>
                                        ))}
                                    </ScrollView>
                                )}
                            </View>

                            {/* CABEÇALHO DA LISTA DE CRIADOUROS */}
                            <View style={styles.listSectionHeader}>
                                <Text style={styles.sectionTitle}>Meus Criadouros</Text>
                                <Text style={styles.countBadgeText}>
                                    {filteredFarms.length}{" "}
                                    {filteredFarms.length === 1 ? "registro" : "registros"}
                                </Text>
                            </View>

                            {farms.length > 0 ? (
                                <SearchFilterBar
                                    searchQuery={searchQuery}
                                    onSearchChange={setSearchQuery}
                                    placeholder="Buscar canil, aviário, fazenda ou responsável..."
                                    chips={tipoFilterChips.length > 2 ? tipoFilterChips : []}
                                    activeChip={selectedTipoFilter}
                                    onChipSelect={setSelectedTipoFilter}
                                />
                            ) : null}
                        </View>
                    }
                    renderItem={({ item, index }) => (
                        <StaggeredItem index={index}>
                            <FarmCard
                                farm={item}
                                animalCount={animalCountByFarm[item.id] || 0}
                                onPress={onCardPress}
                                onEdit={onEdit}
                                onDelete={onDelete}
                            />
                        </StaggeredItem>
                    )}
                    ListEmptyComponent={
                        <EmptyState
                            icon="paw-outline"
                            title={
                                searchQuery || selectedTipoFilter !== "todos"
                                    ? "Nenhum criadouro encontrado"
                                    : "Cadastre seu primeiro criadouro"
                            }
                            subtitle={
                                searchQuery || selectedTipoFilter !== "todos"
                                    ? "Tente limpar a busca ou escolher outro filtro."
                                    : "Toque em Canil, Aviário, Fazenda ou Haras acima para organizar seus animais, raças e reprodução."
                            }
                            actionLabel={
                                searchQuery || selectedTipoFilter !== "todos"
                                    ? undefined
                                    : "Novo criadouro"
                            }
                            onAction={() => openNewCriadouroModal("canil")}
                        />
                    }
                    ListFooterComponent={
                        <PaginationFooter
                            showingCount={showingCount}
                            totalCount={totalCount}
                            hasMore={hasMore}
                            isLoadingMore={isLoadingMore}
                            onLoadMore={loadMore}
                            itemLabel={totalCount === 1 ? "criadouro" : "criadouros"}
                        />
                    }
                />
            </PageTransition>

            <FloatButton
                iconName={"add"}
                onPress={() => openNewCriadouroModal("canil")}
            />

            <CustomModal
                modalTitle={isEditing ? "Editar Criadouro" : "Novo Criadouro"}
                modalVisible={modalVisible}
                setModalVisible={setModalVisible}
                onRequestClose={() => clearForm()}
                footer={
                    <View style={[appStyles.modalActionsButtons, { marginTop: 0 }]}>
                        <CustomButton
                            buttonText={"Cancelar"}
                            onPress={() => {
                                setModalVisible(false);
                                clearForm();
                            }}
                            customTouchableStyle={[
                                appStyles.customTouchableStyleCancel,
                                { marginTop: 0 },
                            ]}
                            customButtonStyle={appStyles.customButtonStyleCancel}
                        />
                        <CustomButton
                            buttonText={
                                submittingFarm
                                    ? isEditing
                                        ? "Salvando..."
                                        : "Criando..."
                                    : isEditing
                                      ? "Salvar alterações"
                                      : "Criar criadouro"
                            }
                            disabled={submittingFarm}
                            onPress={() => (isEditing ? onHandleEditFarm() : onHandleAddFarm())}
                            customTouchableStyle={[
                                appStyles.customTouchableStyleSubmit,
                                { marginTop: 0 },
                            ]}
                            customButtonStyle={appStyles.customButtonStyleSubmit}
                        />
                    </View>
                }
            >
                <Text style={appStyles.fieldLabel}>Tipo de criadouro</Text>
                <View style={styles.modalTipoGrid}>
                    {CRIADOURO_TIPOS.map((tipo) => {
                        const active = newFarmTipo === tipo.id;
                        return (
                            <AnimatedPressable
                                key={tipo.id}
                                style={[
                                    styles.modalTipoChip,
                                    active && {
                                        backgroundColor: tipo.accentBg,
                                        borderColor: tipo.accentColor,
                                    },
                                ]}
                                onPress={() => {
                                    setNewFarmTipo(tipo.id);
                                    setNewFarmEspecie(tipo.defaultSpecies);
                                }}
                                scaleTo={0.95}
                                haptic
                            >
                                <Ionicons
                                    name={tipo.icon}
                                    size={15}
                                    color={active ? tipo.accentColor : palette.inkMuted}
                                />
                                <Text
                                    style={[
                                        styles.modalTipoText,
                                        active && { color: tipo.accentColor },
                                    ]}
                                >
                                    {tipo.shortLabel}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                <Text style={appStyles.fieldLabel}>Espécie principal do criadouro</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={newFarmEspecie}
                        onValueChange={(val) => setNewFarmEspecie(val)}
                    >
                        {SPECIES_LIST.map((sp) => (
                            <Picker.Item
                                key={sp.id}
                                label={`${sp.label} • gestação ${sp.gestationDays}d`}
                                value={sp.id}
                            />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Nome do criadouro</Text>
                <RenderInput
                    icon={selectedTipoInfo.icon}
                    placeholder={selectedTipoInfo.exampleName}
                    value={newFarmName}
                    setValue={setNewFarmName}
                    isPassword={false}
                    keyboardType={"default"}
                    onSubmitEditing={() => ownerRef.current?.focus()}
                />

                <Text style={appStyles.fieldLabel}>Criador / Responsável</Text>
                <RenderInput
                    icon={"person-outline"}
                    placeholder={"Nome do criador ou responsável"}
                    value={newFarmOwner}
                    setValue={setNewFarmOwner}
                    isPassword={false}
                    keyboardType={"default"}
                    onSubmitEditing={() => addressRef.current?.focus()}
                    ref={ownerRef}
                />

                <Text style={appStyles.fieldLabel}>CEP (Auto-preenchimento ViaCEP — opcional)</Text>
                <View style={styles.cepRow}>
                    <View style={{ flex: 1 }}>
                        <RenderInput
                            icon={"locate-outline"}
                            placeholder={"00000-000"}
                            value={newFarmCep}
                            setValue={(val) => {
                                const formatted = formatCep(val);
                                setNewFarmCep(formatted);
                                if (formatted.replace(/\D/g, "").length === 8) {
                                    handleLookupFarmCep(formatted);
                                }
                            }}
                            isPassword={false}
                            keyboardType={"number-pad"}
                        />
                    </View>
                    <TouchableOpacity
                        style={styles.cepBtn}
                        disabled={cepLoading}
                        onPress={() => handleLookupFarmCep()}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="search-outline" size={16} color={palette.inkInverse} />
                        <Text style={styles.cepBtnText}>
                            {cepLoading ? "..." : "Buscar"}
                        </Text>
                    </TouchableOpacity>
                </View>

                <Text style={appStyles.fieldLabel}>Endereço / Cidade</Text>
                <RenderInput
                    icon={"location-outline"}
                    placeholder={"Cidade, bairro ou zona rural"}
                    value={newFarmAddress}
                    setValue={setNewFarmAddress}
                    isPassword={false}
                    keyboardType={"default"}
                    ref={addressRef}
                    onSubmitEditing={() => emailRef.current?.focus()}
                />

                <Text style={appStyles.fieldLabel}>E-mail de contato</Text>
                <RenderInput
                    icon={"mail-outline"}
                    placeholder={"contato@criadouro.com.br"}
                    value={newFarmEmail}
                    setValue={setNewFarmEmail}
                    isPassword={false}
                    keyboardType={"email-address"}
                    ref={emailRef}
                    onSubmitEditing={() => phoneRef.current?.focus()}
                />

                <Text style={appStyles.fieldLabel}>Telefone / WhatsApp</Text>
                <RenderInput
                    icon={"phone-portrait-outline"}
                    placeholder={"(DDD) 99999-9999"}
                    value={newFarmPhone}
                    setValue={setNewFarmPhone}
                    isPassword={false}
                    keyboardType={"phone-pad"}
                    ref={phoneRef}
                />

                {showRuralFields ? (
                    <>
                        <Text style={appStyles.fieldLabel}>
                            Área útil (hectares — opcional, para @/ha/ano)
                        </Text>
                        <RenderInput
                            icon={"map-outline"}
                            placeholder={"Ex: 120"}
                            value={newFarmAreaHa}
                            setValue={setNewFarmAreaHa}
                            isPassword={false}
                            keyboardType={"decimal-pad"}
                        />

                        <Text style={appStyles.fieldLabel}>
                            Valor de mercado da @ (R$ — opcional)
                        </Text>
                        <RenderInput
                            icon={"cash-outline"}
                            placeholder={"Ex: 320"}
                            value={newFarmPrecoArroba}
                            setValue={setNewFarmPrecoArroba}
                            isPassword={false}
                            keyboardType={"decimal-pad"}
                            onSubmitEditing={() =>
                                isEditing ? onHandleEditFarm() : onHandleAddFarm()
                            }
                        />
                    </>
                ) : null}
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    responsiveWrap: {
        flex: 1,
        width: "100%",
        maxWidth: 960,
        alignSelf: "center",
    },
    profileBanner: {
        backgroundColor: palette.primary,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        ...shadows.card,
    },
    profileTopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        marginBottom: spacing.lg,
    },
    avatarWrap: {
        width: 56,
        height: 56,
        borderRadius: radius.pill,
        backgroundColor: "rgba(255, 255, 255, 0.2)",
        borderWidth: 2,
        borderColor: "rgba(255, 255, 255, 0.45)",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
    avatarImage: {
        width: 56,
        height: 56,
        borderRadius: radius.pill,
    },
    avatarInitials: {
        fontSize: 20,
        fontWeight: "800",
        color: palette.inkInverse,
        letterSpacing: 0.5,
    },
    profileInfo: {
        flex: 1,
    },
    greetingText: {
        fontSize: 20,
        fontWeight: "800",
        color: palette.inkInverse,
        letterSpacing: -0.3,
    },
    profileEmail: {
        fontSize: 13,
        color: "rgba(255, 255, 255, 0.85)",
        marginTop: 2,
    },
    profileBadgesRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 8,
    },
    providerPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "rgba(255, 255, 255, 0.16)",
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: radius.pill,
    },
    providerPillText: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkInverse,
    },
    lgpdMiniBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "rgba(15, 23, 42, 0.22)",
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.25)",
    },
    lgpdMiniText: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkInverse,
    },
    kpiStrip: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "rgba(255, 255, 255, 0.13)",
        borderRadius: radius.md,
        paddingVertical: 12,
        paddingHorizontal: 8,
    },
    kpiBox: {
        flex: 1,
        alignItems: "center",
    },
    kpiValue: {
        fontSize: 20,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    kpiLabel: {
        fontSize: 11,
        fontWeight: "600",
        color: "rgba(255, 255, 255, 0.85)",
        marginTop: 2,
    },
    kpiDivider: {
        width: 1,
        height: 28,
        backgroundColor: "rgba(255, 255, 255, 0.22)",
    },
    sectionBlock: {
        marginBottom: spacing.lg,
    },
    toolsStrip: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: 12,
        marginBottom: spacing.lg,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        ...shadows.card,
    },
    toolsStripHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 8,
    },
    toolsStripTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    toolsRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    toolChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    toolChipText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.sm,
        gap: 10,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
        letterSpacing: -0.2,
    },
    sectionSubtitle: {
        fontSize: 12,
        color: palette.inkMuted,
        marginTop: 2,
    },
    quickAddHeaderBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    quickAddHeaderText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primary,
    },
    criadouroOptionsRow: {
        paddingVertical: 4,
        gap: 10,
    },
    criadouroOptionsGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 10,
        paddingVertical: 4,
    },
    criadouroOptionCardDesktop: {
        width: 146,
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: 11,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    criadouroOptionCard: {
        width: 138,
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    optionIconBox: {
        width: 40,
        height: 40,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
    },
    optionTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
    },
    optionSubtitle: {
        fontSize: 11,
        color: palette.inkMuted,
        marginTop: 2,
        lineHeight: 15,
        minHeight: 30,
    },
    optionCtaPill: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 3,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: radius.pill,
        marginTop: 8,
    },
    optionCtaText: {
        fontSize: 11,
        fontWeight: "800",
    },
    listSectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.sm,
    },
    countBadgeText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    modalTipoGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: spacing.md,
    },
    modalTipoChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1.5,
        borderColor: palette.border,
    },
    modalTipoText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    cepRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
    },
    cepBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        height: 50,
        paddingHorizontal: 14,
        borderRadius: radius.md,
        backgroundColor: palette.primary,
    },
    cepBtnText: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.inkInverse,
    },
});
