import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Switch, TouchableOpacity, Image, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CustomModal from "../CustomModal";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";
import Badge from "../ui/Badge";
import { useAuth } from "@/contexts/AuthContext";
import { AlertMessage } from "../../functions/Alert";
import { pickAnimalMedia } from "../../src/field/mediaCapture";
import {
    evaluateAnimalMarketplaceEligibility,
    extractCityStateFromAddress,
} from "../../src/marketplace/eligibility";
import { publishMarketplaceListing } from "../../src/marketplace/marketplaceService";
import { appStyles, palette, radius } from "../../styles/app";

export default function PublishMarketplaceModal({
    modalVisible,
    setModalVisible,
    mode = "animal", // "animal" | "product"
    animal = null,
    farm = null,
    onPublished,
}) {
    const { user } = useAuth();
    const isAnimal = mode === "animal";

    const [prodCategory, setProdCategory] = useState("derivado");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [priceBrl, setPriceBrl] = useState("");
    const [unitLabel, setUnitLabel] = useState("unid.");
    const [vetCrmv, setVetCrmv] = useState("");
    const [city, setCity] = useState("");
    const [stateUf, setStateUf] = useState("");
    const [whatsapp, setWhatsapp] = useState("");
    const [acceptsMumbuca, setAcceptsMumbuca] = useState(false);
    const [photoUri, setPhotoUri] = useState("");
    const [publishing, setPublishing] = useState(false);

    useEffect(() => {
        if (!modalVisible) return;
        const parsed = extractCityStateFromAddress(farm?.endereco);
        setCity(parsed.city || "Maricá");
        setStateUf(parsed.state || "RJ");
        setWhatsapp(String(farm?.telefone || "").replace(/\D/g, ""));
        setAcceptsMumbuca(
            String(parsed.city || "").toLowerCase().includes("maric")
        );
        setVetCrmv("");
        setPriceBrl("");

        if (isAnimal && animal) {
            const racePart = animal.raca ? ` — ${animal.raca}` : "";
            setTitle(`${animal.nome || "Animal"}${racePart}`);
            setDescription(animal.obs || "");
            setUnitLabel("unid.");
            setPhotoUri(animal.fotoUri || "");
        } else {
            setProdCategory("derivado");
            setTitle("");
            setDescription("");
            setUnitLabel("dúzia");
            setPhotoUri("");
        }
    }, [modalVisible, isAnimal, animal, farm]);

    const eligibility = useMemo(() => {
        if (!isAnimal) return null;
        return evaluateAnimalMarketplaceEligibility(animal, {
            vetCrmvNumber: vetCrmv,
        });
    }, [isAnimal, animal, vetCrmv]);

    async function handlePickPhoto() {
        try {
            const media = await pickAnimalMedia({ allowVideo: false, preferCamera: false });
            if (media?.uri) setPhotoUri(media.uri);
        } catch (err) {
            AlertMessage(err.message || "Não foi possível carregar a imagem.");
        }
    }

    async function handlePublish() {
        if (!user?.uid) {
            AlertMessage("Faça login para publicar no Mercado FarmCare.");
            return;
        }
        if (isAnimal && eligibility && !eligibility.eligible) {
            AlertMessage(eligibility.blockingReasons[0], "Trava Sanitária");
            return;
        }

        setPublishing(true);
        try {
            const created = await publishMarketplaceListing(user.uid, {
                farm: farm || {},
                category: isAnimal ? "animal" : prodCategory,
                title,
                description,
                priceBrl,
                unitLabel,
                acceptsMumbuca,
                city,
                state: stateUf,
                whatsapp,
                photoUri: photoUri || null,
                animal: isAnimal ? animal : null,
                vetCrmvNumber: isAnimal ? vetCrmv : undefined,
            });
            setModalVisible(false);
            AlertMessage(
                `Anúncio "${created.title}" publicado no Mercado FarmCare!`,
                "Publicado com Sucesso"
            );
            onPublished?.(created);
        } catch (err) {
            AlertMessage(err.message || "Erro ao publicar anúncio.");
        } finally {
            setPublishing(false);
        }
    }

    const canSubmit = !publishing && (!isAnimal || Boolean(eligibility?.eligible));

    return (
        <CustomModal
            modalVisible={modalVisible}
            setModalVisible={setModalVisible}
            modalTitle={
                isAnimal
                    ? "Publicar Animal no Mercado"
                    : "Publicar Derivado ou Insumo"
            }
            footer={
                <View style={styles.footerRow}>
                    <View style={{ flex: 1 }}>
                        <CustomButton
                            buttonText="Cancelar"
                            onPress={() => setModalVisible(false)}
                            customTouchableStyle={{
                                marginTop: 0,
                                backgroundColor: palette.surfaceMuted,
                            }}
                            customButtonStyle={{ color: palette.inkSecondary }}
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <CustomButton
                            buttonText={publishing ? "Publicando..." : "Publicar Agora"}
                            icon="storefront-outline"
                            disabled={!canSubmit}
                            onPress={handlePublish}
                            customTouchableStyle={{
                                marginTop: 0,
                                opacity: canSubmit ? 1 : 0.45,
                            }}
                        />
                    </View>
                </View>
            }
        >
            {/* BLINDAGEM SANITÁRIA (CAMADA 1) PARA ANIMAIS */}
            {isAnimal && eligibility ? (
                <View style={{ gap: 8, marginBottom: 12 }}>
                    {!eligibility.eligible ? (
                        <View style={styles.blockCard}>
                            <View style={styles.cardTitleRow}>
                                <Ionicons
                                    name="shield-outline"
                                    size={18}
                                    color={palette.danger}
                                />
                                <Text style={styles.blockTitle}>
                                    Trava Sanitária Ativada
                                </Text>
                            </View>
                            {eligibility.blockingReasons.map((reason, idx) => (
                                <Text key={idx} style={styles.blockText}>
                                    • {reason}
                                </Text>
                            ))}
                        </View>
                    ) : (
                        <View style={styles.passCard}>
                            <View style={styles.cardTitleRow}>
                                <Ionicons
                                    name="shield-checkmark"
                                    size={18}
                                    color={palette.primaryDark}
                                />
                                <Text style={styles.passTitle}>
                                    Apto pelo Prontuário Sanitário
                                </Text>
                                <Badge
                                    label={
                                        eligibility.trustTier === "gold_crmv"
                                            ? "Selo Ouro CRMV"
                                            : "Selo Básico"
                                    }
                                    variant={
                                        eligibility.trustTier === "gold_crmv"
                                            ? "warning"
                                            : "primary"
                                    }
                                />
                            </View>
                            <Text style={styles.passSub}>
                                Garantia sanitária recomendada: {eligibility.guaranteeWindowDays}{" "}
                                dias após a entrega.
                            </Text>
                        </View>
                    )}

                    {eligibility.warnings.map((warn, idx) => (
                        <View key={idx} style={styles.warnBox}>
                            <Ionicons
                                name="information-circle-outline"
                                size={16}
                                color={palette.warning}
                            />
                            <Text style={styles.warnText}>{warn}</Text>
                        </View>
                    ))}
                </View>
            ) : null}

            {/* CATEGORIA DE PRODUTO */}
            {!isAnimal ? (
                <View style={{ marginBottom: 10 }}>
                    <Text style={appStyles.fieldLabel}>Tipo de anúncio</Text>
                    <View style={styles.catRow}>
                        {[
                            { id: "derivado", label: "Derivado (Ovos, Mel, Queijo)" },
                            { id: "insumo", label: "Insumo / Ração" },
                        ].map((opt) => {
                            const active = prodCategory === opt.id;
                            return (
                                <TouchableOpacity
                                    key={opt.id}
                                    style={[styles.catPill, active && styles.catPillActive]}
                                    onPress={() => setProdCategory(opt.id)}
                                >
                                    <Text
                                        style={[
                                            styles.catPillText,
                                            active && { color: palette.inkInverse },
                                        ]}
                                    >
                                        {opt.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            ) : null}

            <Text style={appStyles.fieldLabel}>Título do anúncio</Text>
            <RenderInput
                icon="pricetag-outline"
                placeholder={
                    isAnimal
                        ? "Ex: Filhote American Bully — Padrão Micro"
                        : "Ex: Ovos Caipiras Frescos ou Mel Silvestre"
                }
                value={title}
                setValue={setTitle}
            />

            <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                    <Text style={appStyles.fieldLabel}>Preço (R$)</Text>
                    <RenderInput
                        icon="cash-outline"
                        placeholder="Ex: 2500,00"
                        value={priceBrl}
                        setValue={setPriceBrl}
                        keyboardType="decimal-pad"
                    />
                </View>
                {!isAnimal ? (
                    <View style={{ flex: 1 }}>
                        <Text style={appStyles.fieldLabel}>Unidade</Text>
                        <RenderInput
                            icon="cube-outline"
                            placeholder="dúzia, kg, L"
                            value={unitLabel}
                            setValue={setUnitLabel}
                        />
                    </View>
                ) : null}
            </View>

            {isAnimal ? (
                <View>
                    <Text style={appStyles.fieldLabel}>
                        CRMV do Veterinário (opcional — libera Selo Ouro)
                    </Text>
                    <RenderInput
                        icon="medkit-outline"
                        placeholder="Ex: CRMV-RJ 12345"
                        value={vetCrmv}
                        setValue={setVetCrmv}
                    />
                </View>
            ) : (
                <View style={{ marginBottom: 10 }}>
                    <Text style={appStyles.fieldLabel}>Foto do produto (opcional)</Text>
                    {photoUri ? (
                        <View style={styles.photoRow}>
                            <Image source={{ uri: photoUri }} style={styles.photoThumb} />
                            <TouchableOpacity onPress={() => setPhotoUri("")}>
                                <Text style={styles.removeTxt}>Remover foto</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.pickPhotoBtn} onPress={handlePickPhoto}>
                            <Ionicons name="image-outline" size={16} color={palette.primary} />
                            <Text style={styles.pickPhotoTxt}>Escolher imagem do produto</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}

            <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 2 }}>
                    <Text style={appStyles.fieldLabel}>Cidade</Text>
                    <RenderInput
                        icon="location-outline"
                        placeholder="Ex: Maricá"
                        value={city}
                        setValue={setCity}
                    />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={appStyles.fieldLabel}>UF</Text>
                    <RenderInput
                        icon="map-outline"
                        placeholder="RJ"
                        value={stateUf}
                        setValue={setStateUf}
                    />
                </View>
            </View>

            <Text style={appStyles.fieldLabel}>WhatsApp para contato</Text>
            <RenderInput
                icon="logo-whatsapp"
                placeholder="Ex: 21999998888"
                value={whatsapp}
                setValue={setWhatsapp}
                keyboardType="phone-pad"
            />

            <Text style={appStyles.fieldLabel}>Descrição (opcional)</Text>
            <RenderInput
                icon="document-text-outline"
                placeholder="Detalhes de manejo, entrega, retirada ou linhagem"
                value={description}
                setValue={setDescription}
            />

            {/* MOEDA MUMBUCA */}
            <View style={styles.mumbucaBox}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.mumbucaTitle}>
                        Aceita Moeda Mumbuca (Maricá/RJ)
                    </Text>
                    <Text style={styles.mumbucaSub}>
                        Pagamento presencial na retirada/entrega via Mumbuca Pay (sem custódia online na Etapa 1).
                    </Text>
                </View>
                <Switch
                    value={acceptsMumbuca}
                    onValueChange={setAcceptsMumbuca}
                    trackColor={{
                        false: palette.borderStrong,
                        true: palette.primaryLight,
                    }}
                    thumbColor={palette.surface}
                />
            </View>
        </CustomModal>
    );
}

const styles = StyleSheet.create({
    footerRow: {
        flexDirection: "row",
        gap: 10,
    },
    blockCard: {
        backgroundColor: "#FDECEC",
        borderWidth: 1,
        borderColor: "#F5B5B5",
        borderRadius: radius.md,
        padding: 12,
        gap: 4,
    },
    cardTitleRow: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 6,
    },
    blockTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.danger,
    },
    blockText: {
        fontSize: 12,
        color: palette.danger,
        lineHeight: 17,
    },
    passCard: {
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        padding: 12,
        gap: 4,
    },
    passTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.primaryDark,
        flex: 1,
    },
    passSub: {
        fontSize: 11.5,
        color: palette.inkSecondary,
    },
    warnBox: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 6,
        backgroundColor: "#FFF8E1",
        borderWidth: 1,
        borderColor: "#F5D07A",
        borderRadius: radius.sm,
        padding: 9,
    },
    warnText: {
        flex: 1,
        fontSize: 11.5,
        color: palette.inkSecondary,
        lineHeight: 16,
    },
    catRow: {
        flexDirection: "row",
        gap: 8,
    },
    catPill: {
        flex: 1,
        paddingVertical: 9,
        paddingHorizontal: 10,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.borderStrong,
        backgroundColor: palette.surface,
        alignItems: "center",
    },
    catPillActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    catPillText: {
        fontSize: 11.5,
        fontWeight: "700",
        color: palette.inkSecondary,
        textAlign: "center",
    },
    photoRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    photoThumb: {
        width: 56,
        height: 56,
        borderRadius: radius.sm,
    },
    removeTxt: {
        fontSize: 12.5,
        fontWeight: "700",
        color: palette.danger,
    },
    pickPhotoBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        backgroundColor: palette.primarySoft,
        borderRadius: radius.md,
        padding: 11,
    },
    pickPhotoTxt: {
        fontSize: 12.5,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    mumbucaBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: "#FEF9C3",
        borderWidth: 1,
        borderColor: "#FDE047",
        borderRadius: radius.md,
        padding: 12,
        marginTop: 6,
    },
    mumbucaTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: "#854D0E",
    },
    mumbucaSub: {
        fontSize: 11.5,
        color: "#713F12",
        lineHeight: 16,
        marginTop: 2,
    },
});
