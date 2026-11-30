import React, { useMemo, useState } from "react";
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { useLocalSearchParams } from "expo-router";
import EmsCalculatorPanel from "../../components/tools/EmsCalculatorPanel";
import SpeciesStandardsPanel from "../../components/tools/SpeciesStandardsPanel";
import RenderInput from "../../components/RenderInput";
import RenderInputDate from "../../components/RenderInputDate";
import DatePickerToggle from "../../components/DatePickerToggle";
import AnimatedPressable from "../../components/ui/AnimatedPressable";
import Badge from "../../components/ui/Badge";
import { PageTransition } from "../../components/ui/PageTransition";
import { SPECIES_LIST, formatDate } from "../../functions/app";
import {
    calculateCOI,
    simulateMating,
    buildLitterPlan,
} from "../../src/tools/breedingTools";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";

const TOOL_TABS = [
    { id: "ems", label: "EMS Gatos", icon: "sparkles-outline" },
    { id: "normas", label: "Normas & Espécies", icon: "ribbon-outline" },
    { id: "coi", label: "COI", icon: "git-network-outline" },
    { id: "simulador", label: "Acasalamento", icon: "heart-half-outline" },
    { id: "ninhada", label: "Ninhada", icon: "calendar-outline" },
];

export default function FerramentasHubScreen() {
    const params = useLocalSearchParams();
    const initialTab =
        typeof params.tab === "string" && TOOL_TABS.some((t) => t.id === params.tab)
            ? params.tab
            : "ems";

    const [activeTab, setActiveTab] = useState(initialTab);

    // ==================== COI STATE ====================
    const [coiSire, setCoiSire] = useState({
        name: "Apolo",
        s: "Thor",
        d: "Luna",
        ss: "Zeus",
        sd: "Hera",
        ds: "Max",
        dd: "Bella",
    });
    const [coiDam, setCoiDam] = useState({
        name: "Athena",
        s: "Loki",
        d: "Maya",
        ss: "Zeus",
        sd: "Freya",
        ds: "Rex",
        dd: "Nina",
    });

    const coiResult = useMemo(() => calculateCOI(coiSire, coiDam), [coiSire, coiDam]);

    // ==================== SIMULADOR STATE ====================
    const [simSpecies, setSimSpecies] = useState("felino");
    const [simSireName, setSimSireName] = useState("Apolo");
    const [simDamName, setSimDamName] = useState("Athena");
    const [simSireBreed, setSimSireBreed] = useState("British Shorthair");
    const [simDamBreed, setSimDamBreed] = useState("British Shorthair");
    const [simSireEms, setSimSireEms] = useState("BSH n 62");
    const [simDamEms, setSimDamEms] = useState("BSH a 62");

    const simResult = useMemo(
        () =>
            simulateMating({
                species: simSpecies,
                sireName: simSireName,
                damName: simDamName,
                sireBreed: simSireBreed,
                damBreed: simDamBreed,
                sireEms: simSpecies === "felino" ? simSireEms : "",
                damEms: simSpecies === "felino" ? simDamEms : "",
                sirePedigree: coiSire,
                damPedigree: coiDam,
            }),
        [
            simSpecies,
            simSireName,
            simDamName,
            simSireBreed,
            simDamBreed,
            simSireEms,
            simDamEms,
            coiSire,
            coiDam,
        ]
    );

    // ==================== PLANEJADOR DE NINHADA STATE ====================
    const [planSpecies, setPlanSpecies] = useState("felino");
    const [matingDate, setMatingDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 21);
        return d;
    });
    const [showMatingPicker, setShowMatingPicker] = useState(false);
    const [checkedMilestones, setCheckedMilestones] = useState({ m1_cobertura: true });

    const litterPlan = useMemo(
        () => buildLitterPlan({ species: planSpecies, matingDate }),
        [planSpecies, matingDate]
    );

    function toggleMilestone(id) {
        setCheckedMilestones((prev) => ({ ...prev, [id]: !prev[id] }));
    }

    return (
        <View style={appStyles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                <PageTransition fill={false} duration={260} distance={12}>
                    {/* SELETOR DE FERRAMENTAS */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.tabRow}
                    >
                        {TOOL_TABS.map((t) => {
                            const active = activeTab === t.id;
                            return (
                                <AnimatedPressable
                                    key={t.id}
                                    style={[styles.tabPill, active && styles.tabPillActive]}
                                    onPress={() => setActiveTab(t.id)}
                                    scaleTo={0.96}
                                    haptic
                                >
                                    <Ionicons
                                        name={t.icon}
                                        size={16}
                                        color={
                                            active ? palette.inkInverse : palette.inkSecondary
                                        }
                                    />
                                    <Text
                                        style={[
                                            styles.tabText,
                                            active && styles.tabTextActive,
                                        ]}
                                    >
                                        {t.label}
                                    </Text>
                                </AnimatedPressable>
                            );
                        })}
                    </ScrollView>

                    {/* ==================== ABA 1: CALCULADORA EMS ==================== */}
                    {activeTab === "ems" ? (
                        <EmsCalculatorPanel
                            initialFederation={
                                typeof params.federacao === "string" ? params.federacao : "fife"
                            }
                            initialBreed={typeof params.raca === "string" ? params.raca : "BSH"}
                            showEducationalContent
                        />
                    ) : null}

                    {/* ==================== ABA 1B: NORMAS & CALCULADORAS POR ESPÉCIE ==================== */}
                    {activeTab === "normas" ? (
                        <SpeciesStandardsPanel
                            initialModule={
                                typeof params.especie === "string" ? params.especie : "caes"
                            }
                        />
                    ) : null}

                    {/* ==================== ABA 2: CALCULADORA DE COI ==================== */}
                    {activeTab === "coi" ? (
                        <View>
                            <View
                                style={[
                                    styles.resultBanner,
                                    coiResult.riskLevel === "alto"
                                        ? { backgroundColor: palette.danger }
                                        : coiResult.riskLevel === "moderado"
                                          ? { backgroundColor: palette.warning }
                                          : { backgroundColor: palette.primary },
                                ]}
                            >
                                <Text style={styles.bannerEyebrow}>
                                    Coeficiente de Consanguinidade (Fórmula de Wright)
                                </Text>
                                <Text style={styles.bannerBig}>{coiResult.coiPercent}%</Text>
                                <Text style={styles.bannerBadge}>{coiResult.riskLabel}</Text>
                                <Text style={styles.bannerDesc}>{coiResult.recommendation}</Text>
                            </View>

                            {coiResult.commonAncestors.length > 0 ? (
                                <View style={styles.card}>
                                    <Text style={styles.cardTitle}>
                                        Ancestrais em Comum Encontrados
                                    </Text>
                                    {coiResult.commonAncestors.map((a, idx) => (
                                        <View key={idx} style={styles.ancestorRow}>
                                            <Text style={styles.ancestorName}>{a.name}</Text>
                                            <Badge
                                                label={`+${a.contributionPct}% (G${a.sireSideGenerations} × G${a.damSideGenerations})`}
                                                variant="warning"
                                            />
                                        </View>
                                    ))}
                                </View>
                            ) : null}

                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>Pedigree do Reprodutor (Macho)</Text>
                                <RenderInput
                                    icon="male-outline"
                                    placeholder="Nome do reprodutor"
                                    value={coiSire.name}
                                    setValue={(v) => setCoiSire({ ...coiSire, name: v })}
                                />
                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Pai (G1)</Text>
                                        <RenderInput
                                            icon="person-outline"
                                            placeholder="Pai do macho"
                                            value={coiSire.s}
                                            setValue={(v) => setCoiSire({ ...coiSire, s: v })}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Mãe (G1)</Text>
                                        <RenderInput
                                            icon="person-outline"
                                            placeholder="Mãe do macho"
                                            value={coiSire.d}
                                            setValue={(v) => setCoiSire({ ...coiSire, d: v })}
                                        />
                                    </View>
                                </View>
                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avô Paterno (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avô paterno"
                                            value={coiSire.ss}
                                            setValue={(v) => setCoiSire({ ...coiSire, ss: v })}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avó Paterna (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avó paterna"
                                            value={coiSire.sd}
                                            setValue={(v) => setCoiSire({ ...coiSire, sd: v })}
                                        />
                                    </View>
                                </View>
                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avô Materno (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avô materno"
                                            value={coiSire.ds}
                                            setValue={(v) => setCoiSire({ ...coiSire, ds: v })}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avó Materna (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avó materna"
                                            value={coiSire.dd}
                                            setValue={(v) => setCoiSire({ ...coiSire, dd: v })}
                                        />
                                    </View>
                                </View>
                            </View>

                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>Pedigree da Matriz (Fêmea)</Text>
                                <RenderInput
                                    icon="female-outline"
                                    placeholder="Nome da matriz"
                                    value={coiDam.name}
                                    setValue={(v) => setCoiDam({ ...coiDam, name: v })}
                                />
                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Pai (G1)</Text>
                                        <RenderInput
                                            icon="person-outline"
                                            placeholder="Pai da fêmea"
                                            value={coiDam.s}
                                            setValue={(v) => setCoiDam({ ...coiDam, s: v })}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Mãe (G1)</Text>
                                        <RenderInput
                                            icon="person-outline"
                                            placeholder="Mãe da fêmea"
                                            value={coiDam.d}
                                            setValue={(v) => setCoiDam({ ...coiDam, d: v })}
                                        />
                                    </View>
                                </View>
                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avô Paterno (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avô paterno"
                                            value={coiDam.ss}
                                            setValue={(v) => setCoiDam({ ...coiDam, ss: v })}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avó Paterna (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avó paterna"
                                            value={coiDam.sd}
                                            setValue={(v) => setCoiDam({ ...coiDam, sd: v })}
                                        />
                                    </View>
                                </View>
                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avô Materno (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avô materno"
                                            value={coiDam.ds}
                                            setValue={(v) => setCoiDam({ ...coiDam, ds: v })}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Avó Materna (G2)</Text>
                                        <RenderInput
                                            icon="git-branch-outline"
                                            placeholder="Avó materna"
                                            value={coiDam.dd}
                                            setValue={(v) => setCoiDam({ ...coiDam, dd: v })}
                                        />
                                    </View>
                                </View>
                            </View>
                        </View>
                    ) : null}

                    {/* ==================== ABA 3: SIMULADOR DE ACASALAMENTO ==================== */}
                    {activeTab === "simulador" ? (
                        <View>
                            <View style={styles.resultBanner}>
                                <Text style={styles.bannerEyebrow}>
                                    Simulador de Acasalamento (Cães & Gatos)
                                </Text>
                                <Text style={styles.bannerBig}>
                                    {simResult.compatibilityScore}/100
                                </Text>
                                <Text style={styles.bannerBadge}>
                                    COI estimado: {simResult.coi.coiPercent}% • Parto previsto (+
                                    {simResult.gestationDays}d):{" "}
                                    {formatDate(simResult.expectedBirthDateIso)}
                                </Text>
                            </View>

                            {simResult.alerts.map((al, i) => (
                                <View key={i} style={styles.alertBox}>
                                    <Ionicons name="warning" size={18} color={palette.danger} />
                                    <Text style={styles.alertBoxText}>{al}</Text>
                                </View>
                            ))}

                            {simResult.highlights.map((hl, i) => (
                                <View key={i} style={styles.highlightBox}>
                                    <Ionicons
                                        name="checkmark-circle"
                                        size={18}
                                        color={palette.success}
                                    />
                                    <Text style={styles.highlightBoxText}>{hl}</Text>
                                </View>
                            ))}

                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>Dados da Simulação</Text>
                                <Text style={appStyles.fieldLabel}>Espécie</Text>
                                <View style={appStyles.pickerContainer}>
                                    <Picker selectedValue={simSpecies} onValueChange={setSimSpecies}>
                                        <Picker.Item label="Felino (Gatos — 65d)" value="felino" />
                                        <Picker.Item label="Canino (Cachorros — 63d)" value="canino" />
                                    </Picker>
                                </View>

                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Reprodutor</Text>
                                        <RenderInput
                                            icon="male-outline"
                                            placeholder="Nome do macho"
                                            value={simSireName}
                                            setValue={setSimSireName}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Matriz</Text>
                                        <RenderInput
                                            icon="female-outline"
                                            placeholder="Nome da fêmea"
                                            value={simDamName}
                                            setValue={setSimDamName}
                                        />
                                    </View>
                                </View>

                                <View style={styles.twoCol}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Raça Reprodutor</Text>
                                        <RenderInput
                                            icon="paw-outline"
                                            placeholder="Ex: British Shorthair"
                                            value={simSireBreed}
                                            setValue={setSimSireBreed}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={appStyles.fieldLabel}>Raça Matriz</Text>
                                        <RenderInput
                                            icon="paw-outline"
                                            placeholder="Ex: British Shorthair"
                                            value={simDamBreed}
                                            setValue={setSimDamBreed}
                                        />
                                    </View>
                                </View>

                                {simSpecies === "felino" ? (
                                    <View style={styles.twoCol}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={appStyles.fieldLabel}>EMS Reprodutor</Text>
                                            <RenderInput
                                                icon="sparkles-outline"
                                                placeholder="Ex: BSH n 62"
                                                value={simSireEms}
                                                setValue={setSimSireEms}
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={appStyles.fieldLabel}>EMS Matriz</Text>
                                            <RenderInput
                                                icon="sparkles-outline"
                                                placeholder="Ex: BSH a 62"
                                                value={simDamEms}
                                                setValue={setSimDamEms}
                                            />
                                        </View>
                                    </View>
                                ) : null}

                                <Text style={styles.helperNote}>
                                    O cálculo de COI desta simulação usa automaticamente o pedigree preenchido na aba "COI".
                                </Text>
                            </View>
                        </View>
                    ) : null}

                    {/* ==================== ABA 4: CALENDÁRIO & PLANEJADOR DE NINHADA ==================== */}
                    {activeTab === "ninhada" ? (
                        <View>
                            <View style={styles.resultBanner}>
                                <Text style={styles.bannerEyebrow}>
                                    Planejador de Ninhada • {litterPlan.speciesLabel}
                                </Text>
                                <Text style={styles.bannerBig}>
                                    Semana {litterPlan.currentWeek} ({litterPlan.progressPct}%)
                                </Text>
                                <Text style={styles.bannerBadge}>
                                    Parto previsto: {formatDate(litterPlan.expectedBirthDateIso)} (Janela:{" "}
                                    {formatDate(litterPlan.birthWindowStartIso)} a{" "}
                                    {formatDate(litterPlan.birthWindowEndIso)})
                                </Text>
                                <View style={styles.progressTrack}>
                                    <View
                                        style={[
                                            styles.progressFill,
                                            { width: `${Math.min(100, litterPlan.progressPct)}%` },
                                        ]}
                                    />
                                </View>
                            </View>

                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>Configurar Gestação</Text>
                                <Text style={appStyles.fieldLabel}>Espécie</Text>
                                <View style={appStyles.pickerContainer}>
                                    <Picker selectedValue={planSpecies} onValueChange={setPlanSpecies}>
                                        {SPECIES_LIST.map((sp) => (
                                            <Picker.Item
                                                key={sp.id}
                                                label={`${sp.label} (${sp.gestationDays} dias)`}
                                                value={sp.id}
                                            />
                                        ))}
                                    </Picker>
                                </View>

                                <Text style={appStyles.fieldLabel}>Data do acasalamento / cobertura</Text>
                                <RenderInputDate
                                    icon="calendar-outline"
                                    placeholder="Selecione a data"
                                    value={formatDate(matingDate)}
                                    onPress={() => setShowMatingPicker(true)}
                                />
                                <DatePickerToggle
                                    show={showMatingPicker}
                                    value={matingDate}
                                    onChange={(d) => setMatingDate(d)}
                                    onClose={() => setShowMatingPicker(false)}
                                />
                            </View>

                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>
                                    Calendário & Checklist da Ninhada
                                </Text>
                                {litterPlan.milestones.map((ms) => {
                                    const done = Boolean(checkedMilestones[ms.id]);
                                    return (
                                        <TouchableOpacity
                                            key={ms.id}
                                            style={[
                                                styles.milestoneRow,
                                                done && styles.milestoneRowDone,
                                            ]}
                                            onPress={() => toggleMilestone(ms.id)}
                                            activeOpacity={0.8}
                                        >
                                            <Ionicons
                                                name={done ? "checkbox" : "square-outline"}
                                                size={22}
                                                color={done ? palette.primary : palette.inkMuted}
                                            />
                                            <View style={{ flex: 1 }}>
                                                <View style={styles.milestoneHead}>
                                                    <Text
                                                        style={[
                                                            styles.milestoneTitle,
                                                            done && styles.milestoneTitleDone,
                                                        ]}
                                                    >
                                                        {ms.title}
                                                    </Text>
                                                    <Badge
                                                        label={`Sem ${ms.week} • ${formatDate(ms.dateIso)}`}
                                                        variant={done ? "primary" : "info"}
                                                    />
                                                </View>
                                                <Text style={styles.milestoneDesc}>
                                                    {ms.description}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    ) : null}
                </PageTransition>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingBottom: 60,
        maxWidth: 900,
        width: "100%",
        alignSelf: "center",
    },
    tabRow: {
        gap: 8,
        paddingVertical: 4,
        marginBottom: spacing.md,
    },
    tabPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
    },
    tabPillActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    tabText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    tabTextActive: {
        color: palette.inkInverse,
    },
    resultBanner: {
        backgroundColor: palette.primary,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadows.card,
    },
    bannerEyebrow: {
        fontSize: 12,
        fontWeight: "700",
        color: "rgba(255,255,255,0.85)",
    },
    bannerBig: {
        fontSize: 30,
        fontWeight: "800",
        color: palette.inkInverse,
        marginTop: 4,
    },
    bannerBadge: {
        fontSize: 13,
        fontWeight: "700",
        color: "#DCFCE7",
        marginTop: 4,
    },
    bannerDesc: {
        fontSize: 12.5,
        color: "rgba(255,255,255,0.92)",
        marginTop: 8,
        lineHeight: 18,
    },
    progressTrack: {
        height: 8,
        backgroundColor: "rgba(255,255,255,0.22)",
        borderRadius: radius.pill,
        marginTop: 12,
        overflow: "hidden",
    },
    progressFill: {
        height: "100%",
        backgroundColor: "#A7F3D0",
        borderRadius: radius.pill,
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
        marginBottom: spacing.sm,
    },
    twoCol: {
        flexDirection: "row",
        gap: 10,
    },
    ancestorRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    ancestorName: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    alertBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.dangerSoft,
        borderWidth: 1,
        borderColor: "#F5C2C2",
        borderRadius: radius.md,
        padding: 12,
        marginBottom: 8,
    },
    alertBoxText: {
        flex: 1,
        fontSize: 13,
        fontWeight: "600",
        color: palette.danger,
    },
    highlightBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.successSoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        padding: 12,
        marginBottom: 8,
    },
    highlightBoxText: {
        flex: 1,
        fontSize: 13,
        fontWeight: "600",
        color: palette.primaryDark,
    },
    helperNote: {
        fontSize: 12,
        color: palette.inkMuted,
        fontStyle: "italic",
        marginTop: 4,
    },
    milestoneRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    milestoneRowDone: {
        opacity: 0.75,
    },
    milestoneHead: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
    },
    milestoneTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
        flex: 1,
    },
    milestoneTitleDone: {
        textDecorationLine: "line-through",
        color: palette.inkMuted,
    },
    milestoneDesc: {
        fontSize: 12.5,
        color: palette.inkSecondary,
        marginTop: 3,
        lineHeight: 18,
    },
});
