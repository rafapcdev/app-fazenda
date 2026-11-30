import React, { useMemo, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Share,
    Platform,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import RenderInput from "../RenderInput";
import AnimatedPressable from "../ui/AnimatedPressable";
import Badge from "../ui/Badge";
import { AlertMessage } from "../../functions/Alert";
import { buildEmsCardPdfData, exportDocumentToPdf } from "../../src/export/pdfExporter";
import {
    EMS_FEDERATIONS,
    EMS_EYES,
    EMS_GLOSSARY,
    EMS_COMMON_ERRORS,
    getFederationInfo,
    getBreedsForFederation,
    filterEmsCoats,
    buildEmsCode,
} from "../../src/tools/emsCatalog";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";

const POPULAR_CODES = ["BSH", "MCO", "PER", "BEN", "RAG", "SIB", "ABY", "SPH"];

async function copyToClipboardOrShare(text, label = "Código EMS") {
    try {
        if (
            Platform.OS === "web" &&
            typeof navigator !== "undefined" &&
            navigator.clipboard &&
            typeof navigator.clipboard.writeText === "function"
        ) {
            await navigator.clipboard.writeText(text);
            return true;
        }
        await Share.share({ title: label, message: text });
        return true;
    } catch {
        AlertMessage(`${label}: ${text}`, label);
        return false;
    }
}

export default function EmsCalculatorPanel({
    initialFederation = "fife",
    initialBreed = "BSH",
    showEducationalContent = true,
}) {
    const [federation, setFederation] = useState(getFederationInfo(initialFederation).id);
    const [breedCode, setBreedCode] = useState(String(initialBreed || "BSH").toUpperCase());
    const [coatSearch, setCoatSearch] = useState("");
    const [coatCode, setCoatCode] = useState("n");
    const [eyeCode, setEyeCode] = useState("62");
    const [copiedFeedback, setCopiedFeedback] = useState(false);

    const fedInfo = useMemo(() => getFederationInfo(federation), [federation]);
    const breeds = useMemo(() => getBreedsForFederation(federation), [federation]);
    const filteredCoats = useMemo(() => filterEmsCoats(coatSearch), [coatSearch]);

    const decoded = useMemo(
        () =>
            buildEmsCode({
                federation,
                breedCode,
                coatCode,
                eyeCode,
            }),
        [federation, breedCode, coatCode, eyeCode]
    );

    const shareUrl = useMemo(() => {
        const base =
            typeof window !== "undefined" && window.location?.origin
                ? window.location.origin
                : "https://farmcare.app";
        return `${base}/ferramentas/ems?federacao=${encodeURIComponent(federation)}&raca=${encodeURIComponent(breedCode)}`;
    }, [federation, breedCode]);

    async function handleCopyCode() {
        if (!decoded.code) return;
        const ok = await copyToClipboardOrShare(decoded.code, "Código EMS");
        if (ok) {
            setCopiedFeedback(true);
            setTimeout(() => setCopiedFeedback(false), 2000);
        }
    }

    async function handleShareShortcut() {
        await copyToClipboardOrShare(
            `Calculadora EMS (${fedInfo.shortName} • ${breedCode}): ${shareUrl}`,
            "Link da Calculadora EMS"
        );
    }

    return (
        <View>
            {/* CABEÇALHO TÉCNICO */}
            <View style={styles.heroCard}>
                <View style={styles.heroHeaderRow}>
                    <View style={styles.heroIconBox}>
                        <Ionicons name="sparkles" size={24} color={palette.inkInverse} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>Calculadora EMS para Gatos</Text>
                        <Text style={styles.heroSub}>
                            FIFe • FIFE-br • WCF • TICA — catálogo unificado com as fichas do plantel
                        </Text>
                    </View>
                </View>

                {/* RESULTADO EMS EM DESTAQUE */}
                <View style={styles.resultBox}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.resultLabel}>
                            Código EMS ({fedInfo.shortName})
                        </Text>
                        <Text style={styles.resultCode} selectable>
                            {decoded.code || "—"}
                        </Text>
                        {decoded.summary ? (
                            <Text style={styles.resultSummary}>{decoded.summary}</Text>
                        ) : null}
                    </View>

                    <TouchableOpacity
                        style={styles.copyBtn}
                        onPress={handleCopyCode}
                        activeOpacity={0.85}
                    >
                        <Ionicons
                            name={copiedFeedback ? "checkmark-circle" : "copy-outline"}
                            size={17}
                            color={palette.primaryDark}
                        />
                        <Text style={styles.copyBtnText}>
                            {copiedFeedback ? "Copiado!" : "Copiar"}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* SELETOR DE FEDERAÇÃO */}
            <View style={styles.card}>
                <Text style={styles.cardTitle}>Federação Felina</Text>
                <Text style={styles.cardHint}>{fedInfo.description}</Text>

                <View style={styles.fedRow}>
                    {EMS_FEDERATIONS.map((fed) => {
                        const active = federation === fed.id;
                        return (
                            <AnimatedPressable
                                key={fed.id}
                                style={[
                                    styles.fedChip,
                                    active && styles.fedChipActive,
                                ]}
                                onPress={() => {
                                    setFederation(fed.id);
                                    const fedBreeds = getBreedsForFederation(fed.id);
                                    if (!fedBreeds.some((b) => b.code === breedCode) && fedBreeds[0]) {
                                        setBreedCode(fedBreeds[0].code);
                                    }
                                }}
                                scaleTo={0.95}
                                haptic
                            >
                                <Text
                                    style={[
                                        styles.fedChipText,
                                        active && styles.fedChipTextActive,
                                    ]}
                                >
                                    {fed.shortName}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                {/* PASSO 1: RAÇA */}
                <Text style={appStyles.fieldLabel}>1. Raça (norma EMS — 3 letras)</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={breedCode} onValueChange={setBreedCode}>
                        {breeds.map((b) => (
                            <Picker.Item
                                key={b.code}
                                label={`${b.name} (${b.code})`}
                                value={b.code}
                            />
                        ))}
                    </Picker>
                </View>

                {/* ATALHOS DE RAÇAS POPULARES */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.popularRow}
                >
                    {POPULAR_CODES.map((code) => {
                        const active = breedCode === code;
                        return (
                            <TouchableOpacity
                                key={code}
                                style={[
                                    styles.popularChip,
                                    active && styles.popularChipActive,
                                ]}
                                onPress={() => setBreedCode(code)}
                            >
                                <Text
                                    style={[
                                        styles.popularChipText,
                                        active && styles.popularChipTextActive,
                                    ]}
                                >
                                    {code}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {/* PASSO 2: PELAGEM COM FILTRO */}
                <Text style={appStyles.fieldLabel}>2. Variação de pelagem (pesquisar ou selecionar)</Text>
                <RenderInput
                    icon="search-outline"
                    placeholder="Filtrar cor ou padrão (ex: preto, azul, silver, golden, point, tabby...)"
                    value={coatSearch}
                    setValue={setCoatSearch}
                />
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={coatCode} onValueChange={setCoatCode}>
                        <Picker.Item label="Sem pelagem selecionada" value="" />
                        {filteredCoats.map((c) => (
                            <Picker.Item
                                key={c.code}
                                label={`${c.code} — ${c.label}`}
                                value={c.code}
                            />
                        ))}
                    </Picker>
                </View>

                {/* PASSO 3: OLHOS */}
                <Text style={appStyles.fieldLabel}>
                    3. Cor / código dos olhos{" "}
                    {fedInfo.usesEyeCodeScale ? "(escala 61–67)" : "(opcional na TICA)"}
                </Text>
                {fedInfo.usesEyeCodeScale ? (
                    <View style={appStyles.pickerContainer}>
                        <Picker selectedValue={eyeCode} onValueChange={setEyeCode}>
                            {EMS_EYES.map((e) => (
                                <Picker.Item
                                    key={e.code || "none"}
                                    label={e.label}
                                    value={e.code}
                                />
                            ))}
                        </Picker>
                    </View>
                ) : (
                    <Text style={styles.ticaNote}>
                        Na norma TICA o sufixo numérico 61–67 não é anexado automaticamente ao código EMS.
                    </Text>
                )}

                <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                    <TouchableOpacity
                        style={[styles.shareShortcutBtn, { flex: 1, marginTop: 0 }]}
                        onPress={handleShareShortcut}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="share-social-outline" size={15} color={palette.primary} />
                        <Text style={styles.shareShortcutText}>
                            Link ({fedInfo.shortName} • {breedCode})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.shareShortcutBtn,
                            {
                                flex: 1,
                                marginTop: 0,
                                backgroundColor: palette.primary,
                                borderColor: palette.primary,
                            },
                        ]}
                        onPress={() =>
                            exportDocumentToPdf(buildEmsCardPdfData(decoded)).catch((e) =>
                                AlertMessage(`Erro ao gerar PDF: ${e.message}`)
                            )
                        }
                        activeOpacity={0.8}
                    >
                        <Ionicons
                            name="document-text-outline"
                            size={15}
                            color={palette.inkInverse}
                        />
                        <Text
                            style={[styles.shareShortcutText, { color: palette.inkInverse }]}
                        >
                            Exportar Ficha (PDF)
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* DECODIFICAÇÃO DOS SEGMENTOS */}
            <View style={styles.card}>
                <Text style={styles.cardTitle}>Interpretação do Código Gerado</Text>
                <View style={styles.segmentGrid}>
                    <View style={styles.segmentItem}>
                        <Badge label={decoded.breed?.code || "—"} variant="primary" />
                        <Text style={styles.segmentTitle}>Raça</Text>
                        <Text style={styles.segmentDesc}>
                            {decoded.breed?.name || "Selecione uma raça"}
                        </Text>
                    </View>
                    <View style={styles.segmentItem}>
                        <Badge label={decoded.coat?.code || "—"} variant="info" />
                        <Text style={styles.segmentTitle}>Pelagem</Text>
                        <Text style={styles.segmentDesc}>
                            {decoded.coat?.label || "Sem pelagem"}
                        </Text>
                    </View>
                    <View style={styles.segmentItem}>
                        <Badge label={decoded.eye?.code || "N/A"} variant="warning" />
                        <Text style={styles.segmentTitle}>Olhos</Text>
                        <Text style={styles.segmentDesc}>
                            {decoded.eye?.label || "Omitido"}
                        </Text>
                    </View>
                </View>
            </View>

            {showEducationalContent ? (
                <>
                    {/* ERROS COMUNS */}
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Erros comuns ao montar EMS</Text>
                        {EMS_COMMON_ERRORS.map((err, i) => (
                            <View key={i} style={styles.bulletRow}>
                                <Ionicons
                                    name="alert-circle-outline"
                                    size={16}
                                    color={palette.warning}
                                />
                                <Text style={styles.bulletText}>{err}</Text>
                            </View>
                        ))}
                    </View>

                    {/* GLOSSÁRIO */}
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Glossário Técnico EMS</Text>
                        {EMS_GLOSSARY.map((g) => (
                            <View key={g.term} style={styles.glossaryItem}>
                                <Text style={styles.glossaryTerm}>{g.term}</Text>
                                <Text style={styles.glossaryDef}>{g.definition}</Text>
                            </View>
                        ))}
                    </View>
                </>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    heroCard: {
        backgroundColor: palette.primary,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadows.card,
    },
    heroHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: spacing.md,
    },
    heroIconBox: {
        width: 46,
        height: 46,
        borderRadius: radius.md,
        backgroundColor: "rgba(255,255,255,0.18)",
        alignItems: "center",
        justifyContent: "center",
    },
    heroTitle: {
        fontSize: 19,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    heroSub: {
        fontSize: 12,
        color: "rgba(255,255,255,0.86)",
        marginTop: 2,
    },
    resultBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: "rgba(255,255,255,0.14)",
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.24)",
    },
    resultLabel: {
        fontSize: 11,
        fontWeight: "700",
        color: "rgba(255,255,255,0.82)",
        textTransform: "uppercase",
    },
    resultCode: {
        fontSize: 28,
        fontWeight: "800",
        color: palette.inkInverse,
        letterSpacing: 0.8,
        marginTop: 2,
    },
    resultSummary: {
        fontSize: 12,
        color: "rgba(255,255,255,0.92)",
        marginTop: 4,
    },
    copyBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: palette.surface,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radius.pill,
    },
    copyBtnText: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.primaryDark,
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
    cardTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 6,
    },
    cardHint: {
        fontSize: 12,
        color: palette.inkSecondary,
        lineHeight: 18,
        marginBottom: spacing.md,
    },
    fedRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: spacing.md,
    },
    fedChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1.5,
        borderColor: palette.border,
    },
    fedChipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    fedChipText: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.inkSecondary,
    },
    fedChipTextActive: {
        color: palette.inkInverse,
    },
    popularRow: {
        gap: 6,
        marginTop: -6,
        marginBottom: spacing.md,
    },
    popularChip: {
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        borderWidth: 1,
        borderColor: palette.border,
    },
    popularChipActive: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primary,
    },
    popularChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    popularChipTextActive: {
        color: palette.primaryDark,
    },
    ticaNote: {
        fontSize: 12,
        color: palette.inkMuted,
        fontStyle: "italic",
        marginBottom: spacing.md,
    },
    shareShortcutBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 10,
        borderRadius: radius.md,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        marginTop: 4,
    },
    shareShortcutText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    segmentGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 10,
        marginTop: 6,
    },
    segmentItem: {
        flex: 1,
        minWidth: 140,
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.border,
        gap: 4,
    },
    segmentTitle: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.ink,
        marginTop: 4,
    },
    segmentDesc: {
        fontSize: 12,
        color: palette.inkSecondary,
    },
    bulletRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        marginTop: 8,
    },
    bulletText: {
        flex: 1,
        fontSize: 13,
        color: palette.inkSecondary,
        lineHeight: 19,
    },
    glossaryItem: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    glossaryTerm: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    glossaryDef: {
        fontSize: 12.5,
        color: palette.inkSecondary,
        marginTop: 2,
        lineHeight: 18,
    },
});
