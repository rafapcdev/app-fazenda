import React, { useEffect, useMemo, useState } from "react";
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Linking,
    Share,
    StyleSheet,
} from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { accountRef, readAccount } from "@/src/offline/runtimeSync";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import CustomButton from "../../components/CustomButton";
import CustomModal from "../../components/CustomModal";
import RenderInput from "../../components/RenderInput";
import QrCodeSvg from "../../components/ui/QrCodeSvg";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import { PageTransition } from "../../components/ui/PageTransition";
import { AlertMessage } from "../../functions/Alert";
import { getCriadouroTipoInfo } from "../../functions/app";
import {
    buildPublicStorePayload,
    buildStoreUrl,
    buildWhatsAppOrderMessage,
} from "../../functions/farmOperations";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";

function fmtMoney(val) {
    return `R$ ${(Number(val) || 0).toFixed(2).replace(".", ",")}`;
}

export default function PublicStoreScreen() {
    const { farmId } = useLocalSearchParams();
    const navigation = useNavigation();
    const { user } = useAuth();

    const [loading, setLoading] = useState(true);
    const [store, setStore] = useState(null);
    const [cart, setCart] = useState({});
    const [buyerName, setBuyerName] = useState("");
    const [qrModalVisible, setQrModalVisible] = useState(false);

    const storeUrl = useMemo(() => buildStoreUrl(farmId), [farmId]);

    useEffect(() => {
        let active = true;

        async function loadStore() {
            if (!farmId) {
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                // 1) Tenta carregar catálogo público (funciona sem login via QR Code)
                try {
                    const publicSnap = await getDoc(doc(db, "publicStores", String(farmId)));
                    if (publicSnap.exists() && active) {
                        const data = publicSnap.data();
                        setStore(data);
                        navigation.setOptions({ title: data.nome || "Loja do Produtor" });
                        setLoading(false);
                        return;
                    }
                } catch {
                    // Fallback para preview autenticado caso ainda não publicado
                }

                // 2) Fallback: se o próprio criador estiver logado, carrega preview da fazenda
                if (user?.uid) {
                    const userSnap = await readAccount(accountRef(user.uid));
                    const farms = userSnap.data()?.fazendas || [];
                    const found = farms.find((f) => f.id === String(farmId));
                    if (found && active) {
                        const preview = buildPublicStorePayload({
                            farm: found,
                            ownerId: user.uid,
                            lojaConfig: found.lojaOnline,
                        });
                        setStore(preview);
                        navigation.setOptions({ title: preview.nome || "Loja do Produtor" });
                    }
                }
            } catch (err) {
                console.error("Erro ao carregar loja pública:", err);
            } finally {
                if (active) setLoading(false);
            }
        }

        loadStore();
        return () => {
            active = false;
        };
    }, [farmId, user?.uid, navigation]);

    const availableProducts = useMemo(
        () => (store?.produtos || []).filter((p) => p.disponivel !== false),
        [store?.produtos]
    );

    const cartItems = useMemo(() => {
        return availableProducts
            .filter((p) => (cart[p.id] || 0) > 0)
            .map((p) => ({
                ...p,
                quantidade: cart[p.id],
            }));
    }, [availableProducts, cart]);

    const cartTotal = useMemo(
        () =>
            cartItems.reduce(
                (acc, item) => acc + (Number(item.preco) || 0) * (Number(item.quantidade) || 0),
                0
            ),
        [cartItems]
    );

    function updateQty(prodId, delta) {
        setCart((prev) => {
            const next = Math.max(0, (prev[prodId] || 0) + delta);
            return { ...prev, [prodId]: next };
        });
    }

    async function handleOrderWhatsApp() {
        if (cartItems.length === 0) {
            AlertMessage("Adicione pelo menos 1 produto ao carrinho.");
            return;
        }
        const message = buildWhatsAppOrderMessage({
            storeName: store?.nome,
            customerName: buyerName,
            cartItems,
        });
        const cleanPhone = String(store?.whatsapp || "").replace(/\D/g, "");
        const url = cleanPhone
            ? `https://wa.me/${cleanPhone.startsWith("55") ? cleanPhone : `55${cleanPhone}`}?text=${encodeURIComponent(message)}`
            : `https://wa.me/?text=${encodeURIComponent(message)}`;

        try {
            await Linking.openURL(url);
        } catch {
            AlertMessage(message, "Resumo da Encomenda");
        }
    }

    async function handleShare() {
        try {
            await Share.share({
                title: store?.nome || "Loja FarmCare",
                message: `Confira a loja online de ${store?.nome || "nossa exploração"}: ${storeUrl}`,
            });
        } catch {
            AlertMessage(storeUrl, "Link da Loja");
        }
    }

    if (loading) {
        return (
            <View style={appStyles.centeredContainer}>
                <ActivityIndicator size="large" color={palette.primary} />
            </View>
        );
    }

    if (!store || store.ativa === false) {
        return (
            <View style={appStyles.container}>
                <EmptyState
                    icon="storefront-outline"
                    title="Loja indisponível no momento"
                    subtitle="Peça ao produtor para ativar e publicar o catálogo na aba Vendas & Loja."
                />
            </View>
        );
    }

    const tipoInfo = getCriadouroTipoInfo(store.tipoCriadouro);

    return (
        <View style={appStyles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                <PageTransition fill={false} duration={260} distance={12}>
                    {/* BANNER DA LOJA */}
                    <View style={styles.heroStore}>
                        <View style={styles.heroTopRow}>
                            <View
                                style={[
                                    styles.storeIconBox,
                                    { backgroundColor: tipoInfo.accentBg },
                                ]}
                            >
                                <Ionicons
                                    name={tipoInfo.icon}
                                    size={26}
                                    color={tipoInfo.accentColor}
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.storeName}>{store.nome}</Text>
                                {store.cidade ? (
                                    <Text style={styles.storeCity}>{store.cidade}</Text>
                                ) : null}
                            </View>
                            <TouchableOpacity
                                style={styles.qrHeaderBtn}
                                onPress={() => setQrModalVisible(true)}
                            >
                                <Ionicons
                                    name="qr-code-outline"
                                    size={20}
                                    color={palette.inkInverse}
                                />
                            </TouchableOpacity>
                        </View>

                        {store.descricao ? (
                            <Text style={styles.storeDesc}>{store.descricao}</Text>
                        ) : null}

                        <View style={styles.heroFooter}>
                            <Badge label={tipoInfo.shortLabel} variant="primary" />
                            <TouchableOpacity style={styles.shareChip} onPress={handleShare}>
                                <Ionicons
                                    name="share-social-outline"
                                    size={14}
                                    color={palette.inkInverse}
                                />
                                <Text style={styles.shareChipText}>Compartilhar loja</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* CATÁLOGO DE PRODUTOS */}
                    <Text style={styles.sectionTitle}>
                        Produtos Disponíveis ({availableProducts.length})
                    </Text>

                    {availableProducts.length === 0 ? (
                        <EmptyState
                            icon="basket-outline"
                            title="Catálogo em atualização"
                            subtitle="O produtor ainda está adicionando os itens disponíveis para encomenda."
                        />
                    ) : (
                        availableProducts.map((prod) => {
                            const qty = cart[prod.id] || 0;
                            return (
                                <View key={prod.id} style={styles.productCard}>
                                    <View style={{ flex: 1 }}>
                                        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                                            <Text style={styles.prodName}>{prod.nome}</Text>
                                            {prod.categoria === "filhote" ? (
                                                <Badge label="Filhote / Plantel" variant="info" />
                                            ) : null}
                                            {prod.emsCode ? (
                                                <Badge label={`EMS ${prod.emsCode}`} variant="primary" />
                                            ) : null}
                                        </View>
                                        <Text style={styles.prodPrice}>
                                            {fmtMoney(prod.preco)}{" "}
                                            <Text style={styles.prodUnit}>/ {prod.unidade}</Text>
                                        </Text>
                                        {prod.descricao ? (
                                            <Text style={styles.prodDesc}>{prod.descricao}</Text>
                                        ) : null}
                                    </View>

                                    <View style={styles.qtyControl}>
                                        <TouchableOpacity
                                            style={styles.qtyBtn}
                                            onPress={() => updateQty(prod.id, -1)}
                                        >
                                            <Ionicons name="remove" size={16} color={palette.ink} />
                                        </TouchableOpacity>
                                        <Text style={styles.qtyText}>{qty}</Text>
                                        <TouchableOpacity
                                            style={[styles.qtyBtn, styles.qtyBtnAdd]}
                                            onPress={() => updateQty(prod.id, 1)}
                                        >
                                            <Ionicons
                                                name="add"
                                                size={16}
                                                color={palette.inkInverse}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })
                    )}

                    {/* FINALIZAR ENCOMENDA */}
                    {cartItems.length > 0 ? (
                        <View style={styles.checkoutCard}>
                            <Text style={styles.checkoutTitle}>Resumo da Encomenda</Text>
                            {cartItems.map((it) => (
                                <View key={it.id} style={styles.checkoutRow}>
                                    <Text style={styles.checkoutItem}>
                                        {it.quantidade}x {it.nome}
                                    </Text>
                                    <Text style={styles.checkoutSub}>
                                        {fmtMoney(it.quantidade * it.preco)}
                                    </Text>
                                </View>
                            ))}
                            <View style={styles.checkoutTotalRow}>
                                <Text style={styles.checkoutTotalLbl}>Total estimado</Text>
                                <Text style={styles.checkoutTotalVal}>{fmtMoney(cartTotal)}</Text>
                            </View>

                            <RenderInput
                                icon="person-outline"
                                placeholder="Seu nome (para identificar o pedido)"
                                value={buyerName}
                                setValue={setBuyerName}
                            />

                            <CustomButton
                                buttonText="Finalizar Encomenda no WhatsApp"
                                icon="logo-whatsapp"
                                onPress={handleOrderWhatsApp}
                                customTouchableStyle={{ backgroundColor: palette.whatsapp }}
                            />
                        </View>
                    ) : null}
                </PageTransition>
            </ScrollView>

            <CustomModal
                modalVisible={qrModalVisible}
                setModalVisible={setQrModalVisible}
                modalTitle="QR Code da Loja"
            >
                <View style={{ alignItems: "center", gap: 12, paddingVertical: 8 }}>
                    <QrCodeSvg value={storeUrl} size={210} />
                    <Text style={{ fontSize: 13, color: palette.inkSecondary, textAlign: "center" }}>
                        Escaneie com a câmera do celular para abrir {store.nome}
                    </Text>
                    <Text style={{ fontSize: 12, color: palette.inkMuted }} selectable>
                        {storeUrl}
                    </Text>
                </View>
            </CustomModal>
        </View>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingBottom: 60,
        maxWidth: 780,
        width: "100%",
        alignSelf: "center",
    },
    heroStore: {
        backgroundColor: palette.primary,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        ...shadows.card,
    },
    heroTopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    storeIconBox: {
        width: 50,
        height: 50,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
    },
    storeName: {
        fontSize: 20,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    storeCity: {
        fontSize: 13,
        color: "rgba(255,255,255,0.85)",
        marginTop: 2,
    },
    qrHeaderBtn: {
        width: 40,
        height: 40,
        borderRadius: radius.md,
        backgroundColor: "rgba(255,255,255,0.18)",
        alignItems: "center",
        justifyContent: "center",
    },
    storeDesc: {
        fontSize: 13,
        color: "rgba(255,255,255,0.92)",
        lineHeight: 19,
        marginTop: 12,
    },
    heroFooter: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 14,
    },
    shareChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: "rgba(255,255,255,0.18)",
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    shareChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkInverse,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    productCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    prodName: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
    },
    prodPrice: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.primary,
        marginTop: 3,
    },
    prodUnit: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    prodDesc: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 4,
    },
    qtyControl: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    qtyBtn: {
        width: 32,
        height: 32,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        alignItems: "center",
        justifyContent: "center",
    },
    qtyBtnAdd: {
        backgroundColor: palette.primary,
    },
    qtyText: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
        minWidth: 20,
        textAlign: "center",
    },
    checkoutCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginTop: spacing.md,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
        ...shadows.card,
    },
    checkoutTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 10,
    },
    checkoutRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        paddingVertical: 4,
    },
    checkoutItem: {
        fontSize: 13,
        color: palette.inkSecondary,
    },
    checkoutSub: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
    },
    checkoutTotalRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        borderTopWidth: 1,
        borderTopColor: palette.border,
        marginTop: 8,
        marginBottom: 14,
        paddingTop: 10,
    },
    checkoutTotalLbl: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
    },
    checkoutTotalVal: {
        fontSize: 18,
        fontWeight: "800",
        color: palette.primary,
    },
});
