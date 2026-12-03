import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    View,
    Text,
    ScrollView,
    TextInput,
    TouchableOpacity,
    Image,
    RefreshControl,
    ActivityIndicator,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import CustomModal from "../../components/CustomModal";
import CustomButton from "../../components/CustomButton";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import AnimatedPressable from "../../components/ui/AnimatedPressable";
import { PageTransition } from "../../components/ui/PageTransition";
import { openWhatsApp } from "../../functions/app";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import {
    listActiveMarketplaceListings,
    listSellerMarketplaceListings,
    filterAndSortListings,
    updateMarketplaceListingStatus,
    deleteMarketplaceListing,
    buildMarketplaceWhatsAppMessage,
} from "../../src/marketplace/marketplaceService";
import { palette, radius, shadows, spacing } from "../../styles/app";

const CATEGORY_TABS = [
    { id: "todos", label: "Todos", icon: "grid-outline" },
    { id: "animal", label: "Animais", icon: "paw-outline" },
    { id: "derivado", label: "Derivados", icon: "egg-outline" },
    { id: "insumo", label: "Insumos", icon: "cube-outline" },
];

function fmtMoney(val) {
    return `R$ ${(Number(val) || 0).toFixed(2).replace(".", ",")}`;
}

function getCategoryMeta(cat) {
    if (cat === "animal") {
        return { label: "Animal Verificado", icon: "paw-outline", bg: "#E7F4EC", color: "#1F5E3B" };
    }
    if (cat === "derivado") {
        return { label: "Derivado", icon: "egg-outline", bg: "#FEF3DC", color: "#B45309" };
    }
    return { label: "Insumo", icon: "cube-outline", bg: "#E0F2FE", color: "#0369A1" };
}

export default function MercadoScreen() {
    const { user } = useAuth();
    const router = useRouter();

    const [viewMode, setViewMode] = useState("explorar"); // "explorar" | "meus"
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [allListings, setAllListings] = useState([]);
    const [myListings, setMyListings] = useState([]);

    const [searchQuery, setSearchQuery] = useState("");
    const [category, setCategory] = useState("todos");
    const [onlyMumbuca, setOnlyMumbuca] = useState(false);
    const [selectedCity, setSelectedCity] = useState("todas");

    const [selectedListing, setSelectedListing] = useState(null);

    const loadListings = useCallback(async (isRefresh = false) => {
        if (!isRefresh) setLoading(true);
        try {
            const active = await listActiveMarketplaceListings();
            setAllListings(active);
            if (user?.uid) {
                const mine = await listSellerMarketplaceListings(user.uid);
                setMyListings(mine);
            } else {
                setMyListings([]);
            }
        } catch (err) {
            AlertMessage(err?.message || "Não foi possível carregar os anúncios do Mercado.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user?.uid]);

    useEffect(() => {
        loadListings();
    }, [loadListings]);

    const availableCities = useMemo(() => {
        const set = new Set();
        allListings.forEach((l) => {
            if (l.city) set.add(l.city.trim());
        });
        return ["todas", ...Array.from(set).sort()];
    }, [allListings]);

    const filteredListings = useMemo(
        () =>
            filterAndSortListings(allListings, {
                query: searchQuery,
                category,
                onlyMumbuca,
                city: selectedCity,
            }),
        [allListings, searchQuery, category, onlyMumbuca, selectedCity]
    );

    function handleContactSeller(listing, useMumbuca) {
        const tel = String(listing?.whatsapp || "").replace(/\D/g, "");
        if (!tel) {
            AlertMessage(
                "Este anunciante não cadastrou WhatsApp. Você pode acessar o perfil da loja ou aguardar o checkout integrado."
            );
            return;
        }
        const msg = buildMarketplaceWhatsAppMessage(listing, useMumbuca);
        openWhatsApp(tel, msg);
    }

    async function handleToggleStatus(item) {
        const nextStatus = item.status === "active" ? "paused" : "active";
        try {
            await updateMarketplaceListingStatus(item.id, nextStatus);
            await loadListings(true);
        } catch (err) {
            AlertMessage(`Erro ao atualizar anúncio: ${err.message}`);
        }
    }

    function handleDeleteListing(item) {
        ConfirmAction("Remover anúncio", `Excluir "${item.title}" do Mercado?`, async () => {
            try {
                await deleteMarketplaceListing(item.id);
                await loadListings(true);
            } catch (err) {
                AlertMessage(`Erro ao remover anúncio: ${err.message}`);
            }
        });
    }

    const activeDataset = viewMode === "meus" ? myListings : filteredListings;

    return (
        <View style={styles.container}>
            <PageTransition style={styles.responsiveWrap} duration={260} distance={10}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => {
                                setRefreshing(true);
                                loadListings(true);
                            }}
                            colors={[palette.primary]}
                            tintColor={palette.primary}
                        />
                    }
                >
                    {/* HERO DO MARKETPLACE INTEGRADO */}
                    <View style={styles.heroCard}>
                        <View style={styles.heroTop}>
                            <View style={styles.heroIcon}>
                                <Ionicons
                                    name="storefront"
                                    size={24}
                                    color={palette.inkInverse}
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroTitle}>Mercado FarmCare</Text>
                                <Text style={styles.heroSub}>
                                    Animais com Prontuário Verificado, Derivados & Insumos
                                </Text>
                            </View>
                            {user ? (
                                <TouchableOpacity
                                    style={styles.myListingsPill}
                                    onPress={() =>
                                        setViewMode((v) =>
                                            v === "explorar" ? "meus" : "explorar"
                                        )
                                    }
                                >
                                    <Ionicons
                                        name={
                                            viewMode === "meus"
                                                ? "compass-outline"
                                                : "briefcase-outline"
                                        }
                                        size={14}
                                        color={palette.primaryDark}
                                    />
                                    <Text style={styles.myListingsTxt}>
                                        {viewMode === "meus"
                                            ? "Ver Mercado"
                                            : `Meus (${myListings.length})`}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        {/* BUSCA & FILTRO MUMBUCA */}
                        {viewMode === "explorar" ? (
                            <View style={{ gap: 8 }}>
                                <View style={styles.searchBox}>
                                    <Ionicons
                                        name="search-outline"
                                        size={18}
                                        color={palette.inkMuted}
                                    />
                                    <TextInput
                                        style={styles.searchInput}
                                        placeholder="Buscar raça, animal, ovos, mel, criadouro ou cidade..."
                                        placeholderTextColor={palette.inkMuted}
                                        value={searchQuery}
                                        onChangeText={setSearchQuery}
                                    />
                                    {searchQuery ? (
                                        <TouchableOpacity onPress={() => setSearchQuery("")}>
                                            <Ionicons
                                                name="close-circle"
                                                size={18}
                                                color={palette.inkMuted}
                                            />
                                        </TouchableOpacity>
                                    ) : null}
                                </View>

                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.filtersRow}
                                >
                                    {CATEGORY_TABS.map((t) => {
                                        const active = category === t.id;
                                        return (
                                            <TouchableOpacity
                                                key={t.id}
                                                style={[
                                                    styles.filterChip,
                                                    active && styles.filterChipActive,
                                                ]}
                                                onPress={() => setCategory(t.id)}
                                            >
                                                <Ionicons
                                                    name={t.icon}
                                                    size={14}
                                                    color={
                                                        active
                                                            ? palette.inkInverse
                                                            : palette.inkSecondary
                                                    }
                                                />
                                                <Text
                                                    style={[
                                                        styles.filterChipTxt,
                                                        active && { color: palette.inkInverse },
                                                    ]}
                                                >
                                                    {t.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}

                                    <TouchableOpacity
                                        style={[
                                            styles.mumbucaFilterPill,
                                            onlyMumbuca && styles.mumbucaFilterPillActive,
                                        ]}
                                        onPress={() => setOnlyMumbuca((v) => !v)}
                                    >
                                        <Ionicons
                                            name="wallet-outline"
                                            size={14}
                                            color={onlyMumbuca ? "#713F12" : "#854D0E"}
                                        />
                                        <Text style={styles.mumbucaFilterTxt}>
                                            Aceita Mumbuca
                                        </Text>
                                    </TouchableOpacity>
                                </ScrollView>

                                {availableCities.length > 2 ? (
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.filtersRow}
                                    >
                                        {availableCities.map((c) => {
                                            const active = selectedCity === c;
                                            return (
                                                <TouchableOpacity
                                                    key={c}
                                                    style={[
                                                        styles.cityChip,
                                                        active && styles.cityChipActive,
                                                    ]}
                                                    onPress={() => setSelectedCity(c)}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.cityChipTxt,
                                                            active && { color: palette.primaryDark },
                                                        ]}
                                                    >
                                                        {c === "todas" ? "Todas as cidades" : c}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                ) : null}
                            </View>
                        ) : null}
                    </View>

                    {/* LISTA DE ANÚNCIOS */}
                    {loading ? (
                        <View style={styles.loadingWrap}>
                            <ActivityIndicator size="large" color={palette.primary} />
                            <Text style={styles.loadingTxt}>
                                Carregando vitrine do Mercado FarmCare...
                            </Text>
                        </View>
                    ) : activeDataset.length === 0 ? (
                        <EmptyState
                            icon="storefront-outline"
                            title={
                                viewMode === "meus"
                                    ? "Você ainda não publicou anúncios"
                                    : "Nenhum anúncio encontrado"
                            }
                            subtitle={
                                viewMode === "meus"
                                    ? "Entre em um criadouro → abra o Prontuário de um animal (ou a aba Vendas & Loja) e clique em Publicar no Mercado."
                                    : "Tente limpar os filtros ou publique o primeiro animal/produto do seu criadouro!"
                            }
                            actionLabel={user ? "Ir aos Meus Criadouros" : "Entrar como Criador"}
                            onAction={() => router.push(user ? "/" : "/login")}
                        />
                    ) : (
                        <View style={styles.cardsList}>
                            {activeDataset.map((item) => {
                                const meta = getCategoryMeta(item.category);
                                return (
                                    <AnimatedPressable
                                        key={item.id}
                                        style={styles.listingCard}
                                        onPress={() => setSelectedListing(item)}
                                        scaleTo={0.985}
                                        haptic
                                    >
                                        <View style={styles.cardTopRow}>
                                            {item.photoUri ? (
                                                <Image
                                                    source={{ uri: item.photoUri }}
                                                    style={styles.listingThumb}
                                                />
                                            ) : (
                                                <View
                                                    style={[
                                                        styles.listingFallback,
                                                        { backgroundColor: meta.bg },
                                                    ]}
                                                >
                                                    <Ionicons
                                                        name={meta.icon}
                                                        size={26}
                                                        color={meta.color}
                                                    />
                                                </View>
                                            )}

                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.listingTitle} numberOfLines={2}>
                                                    {item.title}
                                                </Text>
                                                <Text style={styles.listingFarm} numberOfLines={1}>
                                                    {item.farmName} • {item.city}
                                                    {item.state ? `-${item.state}` : ""}
                                                </Text>
                                                <Text style={styles.listingPrice}>
                                                    {fmtMoney(item.priceBrl)}{" "}
                                                    <Text style={styles.listingUnit}>
                                                        / {item.unitLabel || "unid."}
                                                    </Text>
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.badgesWrap}>
                                            <Badge label={meta.label} variant="neutral" />
                                            {item.category === "animal" ? (
                                                <Badge
                                                    label={
                                                        item.trustTier === "gold_crmv"
                                                            ? "Selo Ouro CRMV"
                                                            : "Prontuário Verificado"
                                                    }
                                                    icon="shield-checkmark-outline"
                                                    variant={
                                                        item.trustTier === "gold_crmv"
                                                            ? "warning"
                                                            : "primary"
                                                    }
                                                />
                                            ) : null}
                                            {item.acceptsMumbuca ? (
                                                <Badge
                                                    label="Aceita Mumbuca"
                                                    icon="wallet-outline"
                                                    variant="warning"
                                                />
                                            ) : null}
                                            {viewMode === "meus" ? (
                                                <Badge
                                                    label={
                                                        item.status === "active"
                                                            ? "Ativo"
                                                            : item.status === "paused"
                                                              ? "Pausado"
                                                              : "Vendido"
                                                    }
                                                    variant={
                                                        item.status === "active"
                                                            ? "success"
                                                            : "neutral"
                                                    }
                                                />
                                            ) : null}
                                        </View>

                                        {item.category === "animal" && item.healthSummary ? (
                                            <View style={styles.healthPreview}>
                                                <Ionicons
                                                    name="medkit-outline"
                                                    size={14}
                                                    color={palette.primaryDark}
                                                />
                                                <Text style={styles.healthPreviewTxt} numberOfLines={1}>
                                                    {item.healthSummary.breed} •{" "}
                                                    {item.healthSummary.vaccinesAndMedsCount}{" "}
                                                    vacina(s)/remédio(s) • garantia sugerida{" "}
                                                    {item.guaranteeWindowDays}d
                                                </Text>
                                            </View>
                                        ) : null}

                                        {viewMode === "meus" ? (
                                            <View style={styles.ownerActionsRow}>
                                                <TouchableOpacity
                                                    style={styles.ownerBtn}
                                                    onPress={() => handleToggleStatus(item)}
                                                >
                                                    <Ionicons
                                                        name={
                                                            item.status === "active"
                                                                ? "pause-outline"
                                                                : "play-outline"
                                                        }
                                                        size={14}
                                                        color={palette.primaryDark}
                                                    />
                                                    <Text style={styles.ownerBtnTxt}>
                                                        {item.status === "active"
                                                            ? "Pausar"
                                                            : "Reativar"}
                                                    </Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[
                                                        styles.ownerBtn,
                                                        { backgroundColor: "#FDECEC" },
                                                    ]}
                                                    onPress={() => handleDeleteListing(item)}
                                                >
                                                    <Ionicons
                                                        name="trash-outline"
                                                        size={14}
                                                        color={palette.danger}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.ownerBtnTxt,
                                                            { color: palette.danger },
                                                        ]}
                                                    >
                                                        Excluir
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        ) : null}
                                    </AnimatedPressable>
                                );
                            })}
                        </View>
                    )}
                </ScrollView>
            </PageTransition>

            {/* MODAL DE DETALHE DO ANÚNCIO */}
            <CustomModal
                modalVisible={Boolean(selectedListing)}
                setModalVisible={(v) => {
                    if (!v) setSelectedListing(null);
                }}
                modalTitle={selectedListing?.title || "Detalhes do Anúncio"}
                onRequestClose={() => setSelectedListing(null)}
                footer={
                    selectedListing ? (
                        <View style={{ gap: 8 }}>
                            <CustomButton
                                buttonText="Comprar / Combinar no WhatsApp"
                                icon="logo-whatsapp"
                                onPress={() => handleContactSeller(selectedListing, false)}
                                customTouchableStyle={{
                                    marginTop: 0,
                                    backgroundColor: palette.whatsapp,
                                }}
                            />
                            {selectedListing.acceptsMumbuca ? (
                                <CustomButton
                                    buttonText="Pagar com Mumbuca na Entrega (WhatsApp)"
                                    icon="wallet-outline"
                                    onPress={() => handleContactSeller(selectedListing, true)}
                                    customTouchableStyle={{
                                        marginTop: 0,
                                        backgroundColor: "#CA8A04",
                                    }}
                                />
                            ) : null}
                        </View>
                    ) : null
                }
            >
                {selectedListing ? (
                    <View style={{ gap: 12 }}>
                        {selectedListing.photoUri ? (
                            <Image
                                source={{ uri: selectedListing.photoUri }}
                                style={styles.detailImg}
                                resizeMode="cover"
                            />
                        ) : null}

                        <View style={styles.detailHeader}>
                            <Text style={styles.detailPrice}>
                                {fmtMoney(selectedListing.priceBrl)}{" "}
                                <Text style={styles.listingUnit}>
                                    / {selectedListing.unitLabel || "unid."}
                                </Text>
                            </Text>
                            <Text style={styles.detailFarm}>
                                Criador: {selectedListing.farmName} • {selectedListing.city}
                                {selectedListing.state ? `-${selectedListing.state}` : ""}
                            </Text>
                        </View>

                        {selectedListing.description ? (
                            <Text style={styles.detailDesc}>{selectedListing.description}</Text>
                        ) : null}

                        {selectedListing.category === "animal" && selectedListing.healthSummary ? (
                            <View style={styles.healthCard}>
                                <View style={styles.healthCardHead}>
                                    <Ionicons
                                        name="shield-checkmark"
                                        size={18}
                                        color={palette.primaryDark}
                                    />
                                    <Text style={styles.healthCardTitle}>
                                        Prontuário Sanitário Verificado
                                    </Text>
                                </View>
                                <Text style={styles.healthRow}>
                                    • Espécie / Raça: {selectedListing.healthSummary.speciesLabel} •{" "}
                                    {selectedListing.healthSummary.breed}
                                </Text>
                                {selectedListing.healthSummary.ageDays !== null ? (
                                    <Text style={styles.healthRow}>
                                        • Idade aproximada: {selectedListing.healthSummary.ageDays}{" "}
                                        dia(s)
                                    </Text>
                                ) : null}
                                <Text style={styles.healthRow}>
                                    • Vacinas e medicamentos registrados:{" "}
                                    {selectedListing.healthSummary.vaccinesAndMedsCount}
                                </Text>
                                {selectedListing.healthSummary.emsCode ? (
                                    <Text style={styles.healthRow}>
                                        • Código EMS: {selectedListing.healthSummary.emsCode}
                                    </Text>
                                ) : null}
                                {selectedListing.healthSummary.hasVetCertificate ? (
                                    <Text style={styles.healthRow}>
                                        • Selo Ouro: atestado veterinário CRMV{" "}
                                        {selectedListing.healthSummary.vetCrmvNumber}
                                    </Text>
                                ) : null}
                                {selectedListing.healthSummary.requiresGtaNotice ? (
                                    <Text style={styles.healthWarn}>
                                        ⚠️ Transporte desta espécie exige emissão de GTA (MAPA) pelo
                                        criador.
                                    </Text>
                                ) : null}
                            </View>
                        ) : null}

                        {selectedListing.acceptsMumbuca ? (
                            <View style={styles.mumbucaNotice}>
                                <Ionicons name="wallet-outline" size={16} color="#854D0E" />
                                <Text style={styles.mumbucaNoticeTxt}>
                                    Este anunciante aceita Moeda Social Mumbuca (Maricá/RJ) no ato
                                    da entrega/retirada via Mumbuca Pay (pagamento direto, sem
                                    custódia financeira online na Etapa 1).
                                </Text>
                            </View>
                        ) : null}

                        {selectedListing.farmId ? (
                            <TouchableOpacity
                                style={styles.storeProfileBtn}
                                onPress={() => {
                                    const target = selectedListing.farmId;
                                    setSelectedListing(null);
                                    router.push(`/loja/${target}`);
                                }}
                            >
                                <Ionicons
                                    name="storefront-outline"
                                    size={16}
                                    color={palette.info}
                                />
                                <Text style={styles.storeProfileTxt}>
                                    Ver perfil completo da loja do criadouro
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.canvas },
    responsiveWrap: {
        flex: 1,
        width: "100%",
        maxWidth: 960,
        alignSelf: "center",
    },
    scrollContent: {
        padding: spacing.lg,
        paddingBottom: 64,
        gap: 12,
    },
    heroCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        gap: 12,
        ...shadows.card,
    },
    heroTop: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    heroIcon: {
        width: 44,
        height: 44,
        borderRadius: radius.md,
        backgroundColor: palette.primary,
        alignItems: "center",
        justifyContent: "center",
    },
    heroTitle: {
        fontSize: 18,
        fontWeight: "800",
        color: palette.ink,
    },
    heroSub: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    myListingsPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    myListingsTxt: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    searchBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.borderStrong,
        borderRadius: radius.md,
        paddingHorizontal: 12,
        height: 44,
    },
    searchInput: {
        flex: 1,
        fontSize: 13.5,
        color: palette.ink,
    },
    filtersRow: {
        gap: 8,
        paddingVertical: 2,
    },
    filterChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.borderStrong,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    filterChipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    filterChipTxt: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    mumbucaFilterPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: "#FEF9C3",
        borderWidth: 1,
        borderColor: "#FACC15",
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    mumbucaFilterPillActive: {
        backgroundColor: "#FDE047",
        borderColor: "#CA8A04",
    },
    mumbucaFilterTxt: {
        fontSize: 12,
        fontWeight: "800",
        color: "#854D0E",
    },
    cityChip: {
        backgroundColor: palette.surfaceMuted,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
    },
    cityChipActive: {
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    cityChipTxt: {
        fontSize: 11.5,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    loadingWrap: {
        paddingVertical: 48,
        alignItems: "center",
        gap: 10,
    },
    loadingTxt: {
        fontSize: 13,
        color: palette.inkSecondary,
        fontWeight: "600",
    },
    cardsList: {
        gap: 12,
    },
    listingCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        gap: 10,
        ...shadows.card,
    },
    cardTopRow: {
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
    },
    listingThumb: {
        width: 76,
        height: 76,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.border,
    },
    listingFallback: {
        width: 76,
        height: 76,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
    },
    listingTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    listingFarm: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    listingPrice: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.primaryDark,
        marginTop: 4,
    },
    listingUnit: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    badgesWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },
    healthPreview: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: palette.primarySoft,
        borderRadius: radius.sm,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    healthPreviewTxt: {
        flex: 1,
        fontSize: 11.5,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    ownerActionsRow: {
        flexDirection: "row",
        gap: 8,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    ownerBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.primarySoft,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    ownerBtnTxt: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    detailImg: {
        width: "100%",
        height: 220,
        borderRadius: radius.md,
    },
    detailHeader: {
        gap: 3,
    },
    detailPrice: {
        fontSize: 22,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    detailFarm: {
        fontSize: 13,
        color: palette.inkSecondary,
        fontWeight: "600",
    },
    detailDesc: {
        fontSize: 13.5,
        color: palette.ink,
        lineHeight: 20,
    },
    healthCard: {
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        padding: 12,
        gap: 5,
    },
    healthCardHead: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 2,
    },
    healthCardTitle: {
        fontSize: 13.5,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    healthRow: {
        fontSize: 12.5,
        color: palette.ink,
        lineHeight: 18,
    },
    healthWarn: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.warning,
        marginTop: 4,
    },
    mumbucaNotice: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        backgroundColor: "#FEF9C3",
        borderWidth: 1,
        borderColor: "#FDE047",
        borderRadius: radius.md,
        padding: 11,
    },
    mumbucaNoticeTxt: {
        flex: 1,
        fontSize: 12,
        color: "#713F12",
        lineHeight: 17,
    },
    storeProfileBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: palette.infoSoft,
        borderRadius: radius.md,
        padding: 11,
    },
    storeProfileTxt: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.info,
    },
});
