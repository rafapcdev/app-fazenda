import React, { useState, useMemo } from "react";
import { View, Text, ScrollView, Share, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { SPECIES_LIST } from "../../functions/app";
import {
    FASES_LIST,
    buildCustomOperationalReport,
    generateSisbovAnexo,
} from "../../functions/livestock";
import { AlertMessage } from "../../functions/Alert";
import {
    buildTextReportPdfData,
    exportDocumentToPdf,
} from "../../src/export/pdfExporter";
import AnimatedPressable from "../ui/AnimatedPressable";
import CustomButton from "../CustomButton";

const SISBOV_TYPES = [
    { id: "anexo_vii", label: "Anexo VII • Inventário" },
    { id: "anexo_viii", label: "Anexo VIII • Nascimentos" },
    { id: "anexo_ix", label: "Anexo IX • Movimentações" },
];

const REPORT_SECTIONS = [
    { id: "plantel", label: "Plantel" },
    { id: "cria", label: "Fase de Cria" },
    { id: "recriaEngorda", label: "Recria & Engorda" },
    { id: "reproducao", label: "Reprodução" },
    { id: "mapaGerencial", label: "Mapa Gerencial / @" },
    { id: "movimentacoes", label: "Movimentações" },
];

export default function ReportsRoute({ farm, filteredAnimals }) {
    const [sisbovType, setSisbovType] = useState("anexo_vii");
    const [sisbovFormat, setSisbovFormat] = useState("texto");

    const [sections, setSections] = useState({
        plantel: true,
        cria: true,
        recriaEngorda: true,
        reproducao: true,
        mapaGerencial: true,
        movimentacoes: true,
    });
    const [filterFase, setFilterFase] = useState("todas");
    const [filterEspecie, setFilterEspecie] = useState("todas");
    const [reportFormat, setReportFormat] = useState("texto");

    const movimentacoes = Array.isArray(farm?.movimentacoes) ? farm.movimentacoes : [];
    const custos = Array.isArray(farm?.custos) ? farm.custos : [];

    const sisbovPreview = useMemo(
        () =>
            generateSisbovAnexo({
                anexoType: sisbovType,
                farm,
                animals: filteredAnimals,
                movimentacoes,
                format: sisbovFormat,
            }),
        [sisbovType, sisbovFormat, farm, filteredAnimals, movimentacoes]
    );

    const customReportPreview = useMemo(
        () =>
            buildCustomOperationalReport({
                farm,
                animals: filteredAnimals,
                movimentacoes,
                custos,
                sections,
                filterFase,
                filterEspecie,
                format: reportFormat,
            }),
        [farm, filteredAnimals, movimentacoes, custos, sections, filterFase, filterEspecie, reportFormat]
    );

    async function handleShare(title, message) {
        try {
            await Share.share({ title, message });
        } catch (error) {
            AlertMessage(`Não foi possível compartilhar: ${error.message}`);
        }
    }

    async function handleExportPdf(title, subtitle, bodyText) {
        try {
            await exportDocumentToPdf(
                buildTextReportPdfData({
                    title,
                    subtitle,
                    farmName: farm?.nome,
                    bodyText,
                })
            );
        } catch (error) {
            AlertMessage(`Erro ao gerar PDF: ${error.message}`);
        }
    }

    function toggleSection(id) {
        setSections((prev) => ({ ...prev, [id]: !prev[id] }));
    }

    return (
        <ScrollView
            style={appStyles.container}
            contentContainerStyle={{ paddingBottom: 48 }}
            showsVerticalScrollIndicator={false}
        >
            {/* Bloco 1: Emissão de Anexos SISBOV */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <View style={styles.iconBox}>
                        <Ionicons name="barcode-outline" size={20} color={palette.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Emissão de Anexos SISBOV</Text>
                        <Text style={styles.cardSub}>
                            Gere e compartilhe anexos oficiais em documento ou CSV para Excel
                        </Text>
                    </View>
                </View>

                <View style={styles.chipsWrap}>
                    {SISBOV_TYPES.map((t) => {
                        const active = sisbovType === t.id;
                        return (
                            <AnimatedPressable
                                key={t.id}
                                onPress={() => setSisbovType(t.id)}
                                style={[styles.chip, active && styles.chipActive]}
                                scaleTo={0.96}
                                haptic
                            >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {t.label}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                <View style={styles.formatRow}>
                    <AnimatedPressable
                        style={[
                            styles.formatBtn,
                            sisbovFormat === "texto" && styles.formatBtnActive,
                        ]}
                        onPress={() => setSisbovFormat("texto")}
                    >
                        <Text
                            style={[
                                styles.formatText,
                                sisbovFormat === "texto" && styles.formatTextActive,
                            ]}
                        >
                            Documento (Texto)
                        </Text>
                    </AnimatedPressable>
                    <AnimatedPressable
                        style={[
                            styles.formatBtn,
                            sisbovFormat === "csv" && styles.formatBtnActive,
                        ]}
                        onPress={() => setSisbovFormat("csv")}
                    >
                        <Text
                            style={[
                                styles.formatText,
                                sisbovFormat === "csv" && styles.formatTextActive,
                            ]}
                        >
                            Planilha (CSV)
                        </Text>
                    </AnimatedPressable>
                </View>

                <View style={styles.previewBox}>
                    <Text style={styles.previewText} numberOfLines={8}>
                        {sisbovPreview}
                    </Text>
                </View>

                <View style={{ flexDirection: "row", gap: 8 }}>
                    <CustomButton
                        buttonText="Exportar PDF"
                        icon="document-text-outline"
                        customTouchableStyle={{ flex: 1, backgroundColor: palette.primary }}
                        onPress={() =>
                            handleExportPdf(
                                `SISBOV — ${SISBOV_TYPES.find((t) => t.id === sisbovType)?.label || "Anexo"}`,
                                "Documento oficial gerado pelo FarmCare",
                                sisbovPreview
                            )
                        }
                    />
                    <CustomButton
                        buttonText="Compartilhar"
                        icon="share-outline"
                        customTouchableStyle={{ flex: 1, backgroundColor: palette.info }}
                        onPress={() => handleShare("Anexo SISBOV - FarmCare", sisbovPreview)}
                    />
                </View>
            </View>

            {/* Bloco 2: Relatório Operacional Customizável */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <View style={[styles.iconBox, { backgroundColor: palette.infoSoft }]}>
                        <Ionicons name="document-text-outline" size={20} color={palette.info} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Relatório Operacional do Seu Jeito</Text>
                        <Text style={styles.cardSub}>
                            Escolha os blocos, filtre por fase ou espécie e exporte
                        </Text>
                    </View>
                </View>

                <Text style={styles.groupLabel}>Blocos incluídos</Text>
                <View style={styles.chipsWrap}>
                    {REPORT_SECTIONS.map((s) => {
                        const active = Boolean(sections[s.id]);
                        return (
                            <AnimatedPressable
                                key={s.id}
                                onPress={() => toggleSection(s.id)}
                                style={[styles.chip, active && styles.chipActive]}
                                scaleTo={0.96}
                                haptic
                            >
                                <Ionicons
                                    name={active ? "checkmark-circle" : "ellipse-outline"}
                                    size={14}
                                    color={active ? palette.inkInverse : palette.inkMuted}
                                    style={{ marginRight: 4 }}
                                />
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {s.label}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                <Text style={styles.groupLabel}>Filtrar por fase</Text>
                <View style={styles.chipsWrap}>
                    {[{ id: "todas", label: "Todas" }, ...FASES_LIST].map((f) => {
                        const active = filterFase === f.id;
                        return (
                            <AnimatedPressable
                                key={f.id}
                                onPress={() => setFilterFase(f.id)}
                                style={[styles.chip, active && styles.chipActive]}
                                scaleTo={0.96}
                            >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {f.label}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                <Text style={styles.groupLabel}>Filtrar por espécie</Text>
                <View style={styles.chipsWrap}>
                    {[
                        { id: "todas", label: "Todas" },
                        ...SPECIES_LIST.map((sp) => ({
                            id: sp.id,
                            label: sp.label.split(" ")[0],
                        })),
                    ].map((sp) => {
                        const active = filterEspecie === sp.id;
                        return (
                            <AnimatedPressable
                                key={sp.id}
                                onPress={() => setFilterEspecie(sp.id)}
                                style={[styles.chip, active && styles.chipActive]}
                                scaleTo={0.96}
                            >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {sp.label}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                <View style={styles.formatRow}>
                    <AnimatedPressable
                        style={[
                            styles.formatBtn,
                            reportFormat === "texto" && styles.formatBtnActive,
                        ]}
                        onPress={() => setReportFormat("texto")}
                    >
                        <Text
                            style={[
                                styles.formatText,
                                reportFormat === "texto" && styles.formatTextActive,
                            ]}
                        >
                            Resumo Executivo
                        </Text>
                    </AnimatedPressable>
                    <AnimatedPressable
                        style={[
                            styles.formatBtn,
                            reportFormat === "csv" && styles.formatBtnActive,
                        ]}
                        onPress={() => setReportFormat("csv")}
                    >
                        <Text
                            style={[
                                styles.formatText,
                                reportFormat === "csv" && styles.formatTextActive,
                            ]}
                        >
                            Exportar CSV
                        </Text>
                    </AnimatedPressable>
                </View>

                <View style={styles.previewBox}>
                    <Text style={styles.previewText} numberOfLines={10}>
                        {customReportPreview}
                    </Text>
                </View>

                <View style={{ flexDirection: "row", gap: 8 }}>
                    <CustomButton
                        buttonText="Exportar PDF"
                        icon="document-text-outline"
                        customTouchableStyle={{ flex: 1, backgroundColor: palette.primary }}
                        onPress={() =>
                            handleExportPdf(
                                "Relatório Operacional Personalizado",
                                "Relatório consolidado do plantel e indicadores",
                                customReportPreview
                            )
                        }
                    />
                    <CustomButton
                        buttonText="Compartilhar"
                        icon="share-social-outline"
                        customTouchableStyle={{ flex: 1, backgroundColor: palette.info }}
                        onPress={() =>
                            handleShare("Relatório Operacional - FarmCare", customReportPreview)
                        }
                    />
                </View>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: spacing.md,
    },
    iconBox: {
        width: 42,
        height: 42,
        borderRadius: radius.md,
        backgroundColor: palette.primarySoft,
        alignItems: "center",
        justifyContent: "center",
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    cardSub: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    groupLabel: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.inkMuted,
        textTransform: "uppercase",
        marginTop: 8,
        marginBottom: 6,
    },
    chipsWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: spacing.sm,
    },
    chip: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
    },
    chipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    chipText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    chipTextActive: {
        color: palette.inkInverse,
    },
    formatRow: {
        flexDirection: "row",
        gap: 8,
        marginVertical: spacing.sm,
    },
    formatBtn: {
        flex: 1,
        paddingVertical: 9,
        borderRadius: radius.md,
        alignItems: "center",
        backgroundColor: palette.surfaceMuted,
        borderWidth: 1,
        borderColor: palette.border,
    },
    formatBtnActive: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primary,
    },
    formatText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    formatTextActive: {
        color: palette.primaryDark,
    },
    previewBox: {
        backgroundColor: "#14221A",
        borderRadius: radius.md,
        padding: spacing.md,
        marginVertical: spacing.sm,
    },
    previewText: {
        fontSize: 12,
        lineHeight: 18,
        color: "#DCEFE2",
    },
});
