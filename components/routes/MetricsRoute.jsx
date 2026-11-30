import { View, Text, ScrollView, Dimensions, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BarChart } from "react-native-chart-kit";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import {
    calculateCriaIndicators,
    calculateRecriaEngordaIndicators,
    calculateReproductionReport,
    formatDecimalBR,
} from "../../functions/livestock";
import EmptyState from "../ui/EmptyState";
import Badge from "../ui/Badge";
import CreationChartsPanel from "../ui/CreationChartsPanel";
import CustomButton from "../CustomButton";
import { buildCreationAnalytics } from "../../src/analytics/farmCharts";
import { buildMetricsPdfData, exportDocumentToPdf } from "../../src/export/pdfExporter";
import { AlertMessage } from "../../functions/Alert";

function formatPct(value) {
    if (!Number.isFinite(value)) return "0,0%";
    return `${value.toFixed(1).replace(".", ",")}%`;
}

function KpiTile({ icon, label, value, sub, accentBg, accentColor }) {
    return (
        <View style={styles.kpiTile}>
            <View style={[styles.kpiIconBox, { backgroundColor: accentBg }]}>
                <Ionicons name={icon} size={19} color={accentColor} />
            </View>
            <Text style={styles.kpiValue}>{value}</Text>
            <Text style={styles.kpiLabel}>{label}</Text>
            {sub ? <Text style={styles.kpiSub}>{sub}</Text> : null}
        </View>
    );
}

function ProgressMetric({ label, subtitle, pct, countLabel, barColor }) {
    const safePct = Number.isFinite(pct) ? Math.min(Math.max(pct, 0), 100) : 0;

    return (
        <View style={styles.progressItem}>
            <View style={styles.progressHeader}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.progressTitle}>{label}</Text>
                    <Text style={styles.progressSub}>{subtitle}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.progressPct, { color: barColor }]}>{formatPct(pct)}</Text>
                    <Text style={styles.progressCount}>{countLabel}</Text>
                </View>
            </View>
            <View style={styles.track}>
                <View style={[styles.fill, { width: `${safePct}%`, backgroundColor: barColor }]} />
            </View>
        </View>
    );
}

export default function MetricsRoute({ filteredAnimals, farm }) {
    const { width } = Dimensions.get("window");
    const hasAnimals = Boolean(filteredAnimals && filteredAnimals.length > 0);
    const hasFarmOperations = Boolean(
        (farm?.lotesAnimais && farm.lotesAnimais.length > 0) ||
            (farm?.producaoDiaria && farm.producaoDiaria.length > 0) ||
            (farm?.encomendas && farm.encomendas.length > 0) ||
            (farm?.stocksExploracao && farm.stocksExploracao.length > 0)
    );

    if (!hasAnimals && !hasFarmOperations) {
        return (
            <View style={appStyles.container}>
                <EmptyState
                    icon="stats-chart-outline"
                    title="Sem indicadores ainda"
                    subtitle="Cadastre animais, lotes, produção ou vendas para visualizar gráficos, porcentagens, GMD e análise reprodutiva."
                />
            </View>
        );
    }

    async function handleExportMetricsPdf() {
        try {
            const analytics = buildCreationAnalytics({ animals: filteredAnimals || [], farm });
            await exportDocumentToPdf(
                buildMetricsPdfData({
                    farmName: farm?.nome,
                    analytics,
                })
            );
        } catch (err) {
            AlertMessage(`Erro ao exportar PDF: ${err.message}`);
        }
    }

    if (!hasAnimals && hasFarmOperations) {
        return (
            <ScrollView
                style={appStyles.container}
                contentContainerStyle={{
                    paddingBottom: 48,
                    maxWidth: 920,
                    width: "100%",
                    alignSelf: "center",
                }}
                showsVerticalScrollIndicator={false}
            >
                <CustomButton
                    buttonText="Exportar Gráficos & Porcentagens (PDF)"
                    icon="document-text-outline"
                    customTouchableStyle={{ marginBottom: spacing.md }}
                    onPress={handleExportMetricsPdf}
                />
                <CreationChartsPanel animals={[]} farm={farm} />
            </ScrollView>
        );
    }

    const cria = calculateCriaIndicators(filteredAnimals);
    const recriaEngorda = calculateRecriaEngordaIndicators(
        filteredAnimals,
        farm?.rendimentoCarcacaPct ?? 50
    );
    const repro = calculateReproductionReport(filteredAnimals);
    const speciesEntries = Object.entries(repro.porEspecie);

    const chartData = {
        labels: ["Matrizes", "Em Cio", "Cobertas", "Prenhas"],
        datasets: [
            {
                data: [repro.totalFemeas, repro.cio, repro.inseminacao, repro.prenha],
            },
        ],
    };

    return (
        <ScrollView
            style={appStyles.container}
            contentContainerStyle={{
                paddingBottom: 48,
                maxWidth: 920,
                width: "100%",
                alignSelf: "center",
            }}
            showsVerticalScrollIndicator={false}
        >
            {/* 0. Gráficos & Porcentagens Gerais da Criação */}
            <CustomButton
                buttonText="Exportar Indicadores & Gráficos (PDF)"
                icon="document-text-outline"
                customTouchableStyle={{ marginBottom: spacing.md }}
                onPress={handleExportMetricsPdf}
            />
            <CreationChartsPanel animals={filteredAnimals} farm={farm} />

            {/* 1. Fase de Cria */}
            <Text style={styles.sectionTitle}>Desenvolvimento da Fase de Cria</Text>
            <View style={styles.kpiGrid}>
                <KpiTile
                    icon="sparkles-outline"
                    label="Animais em Cria"
                    value={String(cria.totalCria)}
                    sub={`${cria.totalDesmamados} desmamado(s)`}
                    accentBg={palette.primarySoft}
                    accentColor={palette.primary}
                />
                <KpiTile
                    icon="checkmark-done-outline"
                    label="Taxa de Desmama"
                    value={formatPct(cria.taxaDesmama)}
                    sub={`Relação cria/matriz: ${formatPct(cria.relacaoCriaMatriz)}`}
                    accentBg={palette.successSoft}
                    accentColor={palette.success}
                />
                <KpiTile
                    icon="scale-outline"
                    label="Peso Médio Nasc."
                    value={`${formatDecimalBR(cria.pesoMedioNascimento, 1)} kg`}
                    accentBg={palette.infoSoft}
                    accentColor={palette.info}
                />
                <KpiTile
                    icon="trending-up-outline"
                    label="Peso Médio Desmama"
                    value={`${formatDecimalBR(cria.pesoMedioDesmama, 1)} kg`}
                    accentBg={palette.warningSoft}
                    accentColor={palette.warning}
                />
            </View>

            {/* 2. Desempenho da Recria e Engorda */}
            <Text style={styles.sectionTitle}>Desempenho da Recria e Engorda</Text>
            <View style={styles.kpiGrid}>
                <KpiTile
                    icon="speedometer-outline"
                    label="GMD Médio"
                    value={`${formatDecimalBR(recriaEngorda.gmdMedioKgDia, 2)} kg/d`}
                    sub={`+${formatDecimalBR(recriaEngorda.ganhoArrobasMesPorCabeca, 2)} @/mês`}
                    accentBg={palette.successSoft}
                    accentColor={palette.success}
                />
                <KpiTile
                    icon="barbell-outline"
                    label="Estoque Recria+Eng."
                    value={`${formatDecimalBR(recriaEngorda.arrobasRecriaEngorda, 1)} @`}
                    sub={`${recriaEngorda.prontosParaAbate} pronto(s) p/ abate`}
                    accentBg={palette.primarySoft}
                    accentColor={palette.primary}
                />
                <KpiTile
                    icon="leaf-outline"
                    label="Recria"
                    value={`${recriaEngorda.totalRecria} cab.`}
                    sub={`Média ${formatDecimalBR(recriaEngorda.pesoMedioRecriaKg, 1)} kg`}
                    accentBg={palette.infoSoft}
                    accentColor={palette.info}
                />
                <KpiTile
                    icon="flame-outline"
                    label="Engorda"
                    value={`${recriaEngorda.totalEngorda} cab.`}
                    sub={`Média ${formatDecimalBR(recriaEngorda.pesoMedioEngordaKg, 1)} kg`}
                    accentBg={palette.warningSoft}
                    accentColor={palette.warning}
                />
            </View>

            {/* 3. Distribuição por Espécie */}
            {speciesEntries.length > 0 ? (
                <View style={styles.sectionCard}>
                    <Text style={styles.cardTitle}>Composição por Espécie</Text>
                    <View style={styles.speciesWrap}>
                        {speciesEntries.map(([label, qty]) => (
                            <Badge
                                key={label}
                                label={`${label}: ${qty}`}
                                icon="paw-outline"
                                variant="primary"
                            />
                        ))}
                    </View>
                </View>
            ) : null}

            {/* 4. Análise e Estatísticas de Reprodução */}
            <View style={styles.sectionCard}>
                <Text style={styles.cardTitle}>Análise Reprodutiva (Matrizes)</Text>

                <View style={styles.partosRow}>
                    <View style={styles.partoChip}>
                        <Text style={styles.partoNum}>{repro.partos30d}</Text>
                        <Text style={styles.partoLbl}>Partos 30d</Text>
                    </View>
                    <View style={styles.partoChip}>
                        <Text style={styles.partoNum}>{repro.partos60d}</Text>
                        <Text style={styles.partoLbl}>Partos 60d</Text>
                    </View>
                    <View style={styles.partoChip}>
                        <Text style={styles.partoNum}>{repro.partos90d}</Text>
                        <Text style={styles.partoLbl}>Partos 90d</Text>
                    </View>
                </View>

                <ProgressMetric
                    label="Taxa de Detecção do Cio"
                    subtitle="Matrizes em cio sobre total de fêmeas"
                    pct={repro.taxaDeteccaoCio}
                    countLabel={`${repro.cio} de ${repro.totalFemeas}`}
                    barColor={palette.warning}
                />

                <ProgressMetric
                    label="Taxa de Serviço"
                    subtitle="Matrizes cobertas/inseminadas sobre total de fêmeas"
                    pct={repro.taxaServico}
                    countLabel={`${repro.inseminacao} de ${repro.totalFemeas}`}
                    barColor={palette.info}
                />

                <ProgressMetric
                    label="Taxa de Concepção"
                    subtitle="Matrizes prenhas sobre inseminadas"
                    pct={repro.taxaConcepcao}
                    countLabel={`${repro.prenha} de ${repro.inseminacao}`}
                    barColor={palette.primaryLight}
                />

                <ProgressMetric
                    label="Taxa de Prenhez Geral"
                    subtitle="Matrizes prenhas sobre total de fêmeas"
                    pct={repro.taxaPrenhez}
                    countLabel={`${repro.prenha} de ${repro.totalFemeas}`}
                    barColor={palette.success}
                />

                <BarChart
                    data={chartData}
                    width={Math.max(width - 64, 250)}
                    height={200}
                    fromZero
                    showValuesOnTopOfBars
                    yAxisLabel=""
                    yAxisSuffix=""
                    chartConfig={{
                        backgroundColor: palette.surface,
                        backgroundGradientFrom: palette.surface,
                        backgroundGradientTo: palette.surface,
                        decimalPlaces: 0,
                        color: (opacity = 1) => `rgba(31, 94, 59, ${opacity})`,
                        labelColor: () => palette.inkSecondary,
                        barPercentage: 0.55,
                        propsForBackgroundLines: {
                            strokeDasharray: "4",
                            stroke: palette.border,
                        },
                    }}
                    style={{ borderRadius: radius.md, marginLeft: -8, marginTop: 6 }}
                />
            </View>

            {/* 5. Desempenho por Reprodutor */}
            {repro.desempenhoReprodutores.length > 0 ? (
                <View style={styles.sectionCard}>
                    <Text style={styles.cardTitle}>Desempenho por Reprodutor</Text>
                    {repro.desempenhoReprodutores.slice(0, 6).map((rep) => (
                        <View key={rep.reprodutor} style={styles.sireRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sireName}>{rep.reprodutor}</Text>
                                <Text style={styles.sireSub}>
                                    {rep.total} cobertura(s) • {rep.positivas} positiva(s) •{" "}
                                    {rep.pendentes} pendente(s)
                                </Text>
                            </View>
                            <Badge
                                label={formatPct(rep.taxaSucesso)}
                                variant={rep.taxaSucesso >= 50 ? "success" : "warning"}
                            />
                        </View>
                    ))}
                </View>
            ) : null}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    sectionTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    kpiGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    kpiTile: {
        width: "47.8%",
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    kpiIconBox: {
        width: 34,
        height: 34,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
    },
    kpiValue: {
        fontSize: 19,
        fontWeight: "800",
        color: palette.ink,
    },
    kpiLabel: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
        marginTop: 2,
    },
    kpiSub: {
        fontSize: 11,
        color: palette.inkMuted,
        marginTop: 2,
    },
    sectionCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.md,
    },
    speciesWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    partosRow: {
        flexDirection: "row",
        gap: 8,
        marginBottom: spacing.lg,
    },
    partoChip: {
        flex: 1,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        paddingVertical: 10,
        alignItems: "center",
    },
    partoNum: {
        fontSize: 20,
        fontWeight: "800",
        color: palette.primary,
    },
    partoLbl: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.primaryDark,
        marginTop: 2,
    },
    progressItem: {
        marginBottom: spacing.md,
    },
    progressHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 6,
    },
    progressTitle: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    progressSub: {
        fontSize: 12,
        color: palette.inkMuted,
        marginTop: 1,
    },
    progressPct: {
        fontSize: 15,
        fontWeight: "800",
    },
    progressCount: {
        fontSize: 11,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    track: {
        height: 8,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        overflow: "hidden",
    },
    fill: {
        height: "100%",
        borderRadius: radius.pill,
    },
    sireRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
        gap: 8,
    },
    sireName: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    sireSub: {
        fontSize: 12,
        color: palette.inkMuted,
        marginTop: 2,
    },
});
