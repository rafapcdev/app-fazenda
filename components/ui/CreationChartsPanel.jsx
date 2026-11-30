import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { buildCreationAnalytics } from "../../src/analytics/farmCharts";
import { palette, radius, shadows, spacing } from "../../styles/theme";

/**
 * Gráfico de Rosca (Donut/Pizza) em SVG vetorial 100% compatível com Web, Android e iOS.
 */
function DonutChartSvg({ slices = [], size = 148, strokeWidth = 24, centerLabel, centerValue }) {
    const r = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * r;
    const total = slices.reduce((acc, s) => acc + (s.value || 0), 0);

    let cumulative = 0;

    return (
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
            <Svg width={size} height={size}>
                <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
                    <Circle
                        cx={size / 2}
                        cy={size / 2}
                        r={r}
                        stroke={palette.surfaceMuted}
                        strokeWidth={strokeWidth}
                        fill="transparent"
                    />
                    {total > 0
                        ? slices.map((slice) => {
                              const fraction = slice.value / total;
                              const dash = fraction * circumference;
                              const gap = Math.max(0, circumference - dash);
                              const offset = -cumulative * circumference;
                              cumulative += fraction;
                              return (
                                  <Circle
                                      key={slice.id}
                                      cx={size / 2}
                                      cy={size / 2}
                                      r={r}
                                      stroke={slice.color}
                                      strokeWidth={strokeWidth}
                                      strokeDasharray={`${dash} ${gap}`}
                                      strokeDashoffset={offset}
                                      fill="transparent"
                                  />
                              );
                          })
                        : null}
                </G>
            </Svg>
            <View style={styles.donutCenter}>
                <Text style={styles.donutValue}>{centerValue}</Text>
                <Text style={styles.donutLabel}>{centerLabel}</Text>
            </View>
        </View>
    );
}

function PercentBar({ label, percent, detail, color = palette.primary }) {
    const safePct = Math.max(0, Math.min(100, Number(percent) || 0));
    return (
        <View style={styles.barBlock}>
            <View style={styles.barHeader}>
                <Text style={styles.barLabel}>{label}</Text>
                <Text style={[styles.barPct, { color }]}>{safePct}%</Text>
            </View>
            <View style={styles.barTrack}>
                <View
                    style={[
                        styles.barFill,
                        { width: `${safePct}%`, backgroundColor: color },
                    ]}
                />
            </View>
            {detail ? <Text style={styles.barDetail}>{detail}</Text> : null}
        </View>
    );
}

function fmtMoney(v) {
    return `R$ ${(Number(v) || 0).toFixed(2).replace(".", ",")}`;
}

/**
 * Painel visual com Gráficos (Pizza/Rosca + Barras) e Porcentagens da Criação.
 * Aceita uma única `farm` (na aba Indicadores) ou lista de `farms` (no Painel do Criador).
 */
export default function CreationChartsPanel({ animals = [], farms = [], farm = null, compact = false }) {
    const analytics = useMemo(
        () => buildCreationAnalytics({ animals, farms, farm }),
        [animals, farms, farm]
    );

    const hasAnyData =
        analytics.totalAnimalsAndBatches > 0 ||
        analytics.productionDistribution.length > 0 ||
        analytics.financialBreakdown.volumeNegocios > 0 ||
        analytics.stockHealth.totalItems > 0;

    if (!hasAnyData) {
        return null;
    }

    return (
        <View style={styles.wrapper}>
            {/* 1. DISTRIBUIÇÃO POR ESPÉCIE (DONUT + %) */}
            {analytics.speciesDistribution.length > 0 ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="pie-chart-outline" size={18} color={palette.primary} />
                        <Text style={styles.cardTitle}>
                            Distribuição da Criação por Espécie (%)
                        </Text>
                    </View>

                    <View style={styles.donutRow}>
                        <DonutChartSvg
                            slices={analytics.speciesDistribution}
                            centerValue={analytics.totalAnimalsAndBatches}
                            centerLabel="Total"
                        />
                        <View style={styles.legendCol}>
                            {analytics.speciesDistribution.map((s) => (
                                <View key={s.id} style={styles.legendRow}>
                                    <View
                                        style={[styles.legendDot, { backgroundColor: s.color }]}
                                    />
                                    <Text style={styles.legendLabel} numberOfLines={1}>
                                        {s.label}
                                    </Text>
                                    <Text style={styles.legendVal}>
                                        {s.value} ({s.percent}%)
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                </View>
            ) : null}

            {/* 2. SEXO & FASES PRODUTIVAS (%) */}
            {!compact && (analytics.sexDistribution.length > 0 || analytics.phaseDistribution.length > 0) ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="bar-chart-outline" size={18} color={palette.primary} />
                        <Text style={styles.cardTitle}>
                            Composição por Sexo e Fases Produtivas (%)
                        </Text>
                    </View>

                    {analytics.sexDistribution.map((s) => (
                        <PercentBar
                            key={s.id}
                            label={s.label}
                            percent={s.percent}
                            detail={`${s.value} animais`}
                            color={s.color}
                        />
                    ))}

                    {analytics.phaseDistribution.length > 0 ? (
                        <View style={styles.subDivider}>
                            <Text style={styles.subHeading}>Por fase (Cria / Recria / Engorda)</Text>
                            {analytics.phaseDistribution.map((p) => (
                                <PercentBar
                                    key={p.id}
                                    label={p.label}
                                    percent={p.percent}
                                    detail={`${p.value} animais`}
                                    color={p.color}
                                />
                            ))}
                        </View>
                    ) : null}
                </View>
            ) : null}

            {/* 3. TAXAS REPRODUTIVAS (%) */}
            {animals.length > 0 ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="heart-outline" size={18} color={palette.primary} />
                        <Text style={styles.cardTitle}>Porcentagens Reprodutivas do Plantel</Text>
                    </View>
                    {analytics.reproductionRates.map((rate) => (
                        <PercentBar
                            key={rate.id}
                            label={rate.label}
                            percent={rate.percent}
                            detail={rate.detail}
                            color={rate.color}
                        />
                    ))}
                </View>
            ) : null}

            {/* 4. PRODUÇÃO DIÁRIA / ACUMULADA (%) */}
            {analytics.productionDistribution.length > 0 ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="egg-outline" size={18} color={palette.primary} />
                        <Text style={styles.cardTitle}>
                            Gráfico de Produção Acumulada (%)
                        </Text>
                    </View>
                    {analytics.productionDistribution.map((p) => (
                        <PercentBar
                            key={p.id}
                            label={p.label}
                            percent={p.percent}
                            detail={`${p.value} unidades registradas`}
                            color={p.color}
                        />
                    ))}
                </View>
            ) : null}

            {/* 5. FINANCEIRO (VENDAS / RECEBIDO % / MARGEM %) & SAÚDE DE STOCKS (%) */}
            {analytics.financialBreakdown.volumeNegocios > 0 ||
            analytics.stockHealth.totalItems > 0 ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="cash-outline" size={18} color={palette.primary} />
                        <Text style={styles.cardTitle}>
                            Desempenho Comercial & Saúde de Stocks (%)
                        </Text>
                    </View>

                    {analytics.financialBreakdown.volumeNegocios > 0 ? (
                        <>
                            <PercentBar
                                label="Receita já Recebida"
                                percent={analytics.financialBreakdown.recebidoPct}
                                detail={`${fmtMoney(analytics.financialBreakdown.recebido)} de ${fmtMoney(analytics.financialBreakdown.volumeNegocios)}`}
                                color="#1F7A47"
                            />
                            <PercentBar
                                label="A Receber (Pendente)"
                                percent={analytics.financialBreakdown.aReceberPct}
                                detail={fmtMoney(analytics.financialBreakdown.aReceber)}
                                color="#D97706"
                            />
                            <PercentBar
                                label="Margem de Lucro Estimada"
                                percent={Math.max(0, analytics.financialBreakdown.margemLucroPct)}
                                detail={`Lucro estimado: ${fmtMoney(analytics.financialBreakdown.lucroEstimado)}`}
                                color="#0369A1"
                            />
                        </>
                    ) : null}

                    {analytics.stockHealth.totalItems > 0 ? (
                        <View style={styles.subDivider}>
                            <PercentBar
                                label="Stocks acima do limiar mínimo"
                                percent={analytics.stockHealth.okPercent}
                                detail={`${analytics.stockHealth.okCount} saudáveis • ${analytics.stockHealth.lowCount} em alerta (${analytics.stockHealth.lowPercent}%)`}
                                color={analytics.stockHealth.lowCount > 0 ? "#D97706" : "#1F7A47"}
                            />
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        marginBottom: spacing.md,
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
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: spacing.md,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
        flex: 1,
    },
    donutRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
    },
    donutCenter: {
        position: "absolute",
        alignItems: "center",
        justifyContent: "center",
    },
    donutValue: {
        fontSize: 22,
        fontWeight: "800",
        color: palette.ink,
    },
    donutLabel: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    legendCol: {
        flex: 1,
        minWidth: 170,
        gap: 8,
    },
    legendRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    legendDot: {
        width: 11,
        height: 11,
        borderRadius: radius.pill,
    },
    legendLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
        flex: 1,
    },
    legendVal: {
        fontSize: 12.5,
        fontWeight: "800",
        color: palette.inkSecondary,
    },
    barBlock: {
        marginBottom: 12,
    },
    barHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 4,
    },
    barLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
    },
    barPct: {
        fontSize: 13,
        fontWeight: "800",
    },
    barTrack: {
        height: 10,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        overflow: "hidden",
    },
    barFill: {
        height: "100%",
        borderRadius: radius.pill,
    },
    barDetail: {
        fontSize: 11.5,
        color: palette.inkMuted,
        marginTop: 3,
    },
    subDivider: {
        marginTop: 8,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    subHeading: {
        fontSize: 12.5,
        fontWeight: "800",
        color: palette.inkSecondary,
        marginBottom: 8,
    },
});
