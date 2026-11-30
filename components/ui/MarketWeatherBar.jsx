import React, { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
    fetchFinancialMarketSnapshot,
    fetchWeatherForCity,
    calculateFinanceBenchmarks,
    buildLivestockQuotes,
} from "../../src/services/externalApis";
import Badge from "./Badge";
import { palette, radius, shadows, spacing } from "../../styles/theme";

function fmtMoney(v, prefix = "R$") {
    return `${prefix} ${(Number(v) || 0).toFixed(2).replace(".", ",")}`;
}

export default function MarketWeatherBar({
    city = "São Paulo",
    patrimonioBrl = 0,
    lucroMensalBrl = 0,
    customArrobaBrl = 320,
    showFinanceBenchmarks = false,
}) {
    const [market, setMarket] = useState(null);
    const [weather, setWeather] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showMacroFinance, setShowMacroFinance] = useState(false);

    const loadAll = useCallback(
        async (isMountedCheck = () => true) => {
            setLoading(true);
            try {
                const [m, w] = await Promise.all([
                    fetchFinancialMarketSnapshot(),
                    fetchWeatherForCity(city),
                ]);
                if (!isMountedCheck()) return;
                setMarket(m);
                setWeather(w);
            } finally {
                if (isMountedCheck()) setLoading(false);
            }
        },
        [city]
    );

    useEffect(() => {
        let mounted = true;
        loadAll(() => mounted);
        return () => {
            mounted = false;
        };
    }, [loadAll]);

    const quotes = useMemo(() => {
        if (!market) return null;
        return buildLivestockQuotes({ market, customArrobaBrl });
    }, [market, customArrobaBrl]);

    if (loading && !market && !weather) {
        return (
            <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={palette.primary} />
                <Text style={styles.loadingText}>
                    Carregando cotações agro (@, milho, ovos, leite) e clima (ITU)...
                </Text>
            </View>
        );
    }

    const benchmarks =
        showFinanceBenchmarks && market && patrimonioBrl > 0
            ? calculateFinanceBenchmarks({ patrimonioBrl, lucroMensalBrl, market })
            : null;

    return (
        <View style={styles.wrapper}>
            {/* 1. MERCADO ANIMAL & INSUMOS (@ BOI, VACA, MILHO, LEITE, OVOS, SUÍNO) */}
            {market && quotes ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="leaf-outline" size={16} color={palette.primary} />
                        <Text style={styles.cardTitle}>Mercado Agro & Criação (Referência)</Text>
                        <TouchableOpacity
                            onPress={() => loadAll()}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                            <Ionicons name="refresh-outline" size={16} color={palette.inkMuted} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.pillGrid}>
                        <View style={styles.metricPill}>
                            <Text style={styles.pillLbl}>Boi Gordo (@)</Text>
                            <Text style={[styles.pillVal, { color: palette.primary }]}>
                                {fmtMoney(quotes.boiArrobaBrl)}
                            </Text>
                            <Text style={styles.pillSub}>
                                Vaca: {fmtMoney(quotes.vacaArrobaBrl)}
                            </Text>
                        </View>

                        <View style={styles.metricPill}>
                            <Text style={styles.pillLbl}>Milho (sc 60kg)</Text>
                            <Text style={styles.pillVal}>{fmtMoney(quotes.milhoSaca60KgBrl)}</Text>
                            <Text style={styles.pillSub}>
                                Soja: {fmtMoney(quotes.sojaSaca60KgBrl)}
                            </Text>
                        </View>

                        <View style={styles.metricPill}>
                            <Text style={styles.pillLbl}>Ovos / Leite</Text>
                            <Text style={styles.pillVal}>{fmtMoney(quotes.ovosDuziaBrl)}/dz</Text>
                            <Text style={styles.pillSub}>
                                Leite: {fmtMoney(quotes.leiteLitroBrl)}/L
                            </Text>
                        </View>

                        <View style={styles.metricPill}>
                            <Text style={styles.pillLbl}>Suíno / Frango</Text>
                            <Text style={styles.pillVal}>{fmtMoney(quotes.suinoKgVivoBrl)}/kg</Text>
                            <Text style={styles.pillSub}>
                                Frango: {fmtMoney(quotes.frangoKgVivoBrl)}/kg
                            </Text>
                        </View>
                    </View>

                    {/* SEÇÃO RECOLHIDA POR PADRÃO: CÂMBIO & JUROS (DÓLAR / EURO / SELIC / CDI) */}
                    <TouchableOpacity
                        style={styles.macroToggle}
                        onPress={() => setShowMacroFinance((prev) => !prev)}
                        activeOpacity={0.8}
                    >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Ionicons
                                name="cash-outline"
                                size={14}
                                color={palette.inkSecondary}
                            />
                            <Text style={styles.macroToggleText}>
                                {showMacroFinance
                                    ? "Ocultar Câmbio & Juros (USD / EUR / SELIC)"
                                    : "Ver Câmbio & Juros (USD / EUR / SELIC / CDI)"}
                            </Text>
                        </View>
                        <Ionicons
                            name={showMacroFinance ? "chevron-up" : "chevron-down"}
                            size={16}
                            color={palette.inkMuted}
                        />
                    </TouchableOpacity>

                    {showMacroFinance ? (
                        <View style={styles.macroDrawer}>
                            <View style={styles.pillGrid}>
                                <View style={styles.macroMiniPill}>
                                    <Text style={styles.pillLbl}>Dólar (USD)</Text>
                                    <Text style={styles.macroVal}>{fmtMoney(market.usdBrl)}</Text>
                                    <Text
                                        style={[
                                            styles.pillSub,
                                            {
                                                color:
                                                    market.usdVarPct >= 0
                                                        ? palette.danger
                                                        : palette.success,
                                            },
                                        ]}
                                    >
                                        {market.usdVarPct >= 0 ? "+" : ""}
                                        {market.usdVarPct}% • @ = US$ {quotes.boiArrobaUsd}
                                    </Text>
                                </View>
                                <View style={styles.macroMiniPill}>
                                    <Text style={styles.pillLbl}>Euro (EUR)</Text>
                                    <Text style={styles.macroVal}>{fmtMoney(market.eurBrl)}</Text>
                                    <Text
                                        style={[
                                            styles.pillSub,
                                            {
                                                color:
                                                    market.eurVarPct >= 0
                                                        ? palette.danger
                                                        : palette.success,
                                            },
                                        ]}
                                    >
                                        {market.eurVarPct >= 0 ? "+" : ""}
                                        {market.eurVarPct}%
                                    </Text>
                                </View>
                                <View style={styles.macroMiniPill}>
                                    <Text style={styles.pillLbl}>SELIC / CDI</Text>
                                    <Text style={styles.macroVal}>
                                        {market.selicPct}% / {market.cdiPct}%
                                    </Text>
                                    <Text style={styles.pillSub}>IPCA {market.ipcaPct}% a.a.</Text>
                                </View>
                            </View>

                            {benchmarks ? (
                                <View style={styles.benchBox}>
                                    <Text style={styles.benchText}>
                                        Patrimônio em Dólar:{" "}
                                        <Text style={styles.benchStrong}>
                                            {fmtMoney(benchmarks.patrimonioUsd, "US$")}
                                        </Text>{" "}
                                        • Referência CDI mensal ({benchmarks.cdiMensalPct}%):{" "}
                                        <Text style={styles.benchStrong}>
                                            {fmtMoney(benchmarks.rendimentoCdiMensalBrl)}
                                        </Text>
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    ) : null}
                </View>
            ) : null}

            {/* 2. CLIMA & ESTRESSE TÉRMICO ANIMAL (Open-Meteo + ITU) */}
            {weather ? (
                <View style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Ionicons name="partly-sunny-outline" size={16} color={palette.info} />
                        <Text style={styles.cardTitle} numberOfLines={1}>
                            Clima & Bem-Estar • {weather.city}
                        </Text>
                        <Badge
                            label={`ITU ${weather.itu}`}
                            variant={
                                weather.thermalStatus === "estresse"
                                    ? "danger"
                                    : weather.thermalStatus === "alerta"
                                      ? "warning"
                                      : "primary"
                            }
                        />
                    </View>

                    <View style={styles.weatherRow}>
                        <Text style={styles.weatherTemp}>{weather.temperatureC}°C</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.weatherLabel}>{weather.thermalLabel}</Text>
                            <Text style={styles.weatherMeta}>
                                Umidade {weather.humidityPct}% • Vento {weather.windKmh} km/h • Chuva{" "}
                                {weather.rainMm} mm
                            </Text>
                        </View>
                    </View>
                    <Text style={styles.weatherAdvice}>{weather.thermalAdvice}</Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        marginBottom: spacing.md,
        gap: 10,
    },
    loadingBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: palette.surface,
        borderRadius: radius.md,
        padding: 12,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
    },
    loadingText: {
        fontSize: 12,
        color: palette.inkMuted,
        fontWeight: "600",
    },
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 10,
    },
    cardTitle: {
        fontSize: 13.5,
        fontWeight: "800",
        color: palette.ink,
        flex: 1,
    },
    pillGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    metricPill: {
        flex: 1,
        minWidth: 120,
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: palette.border,
    },
    pillLbl: {
        fontSize: 10.5,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    pillVal: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
        marginTop: 2,
    },
    pillSub: {
        fontSize: 11,
        fontWeight: "600",
        color: palette.inkSecondary,
        marginTop: 2,
    },
    macroToggle: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    macroToggleText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    macroDrawer: {
        marginTop: 10,
        paddingTop: 8,
    },
    macroMiniPill: {
        flex: 1,
        minWidth: 120,
        backgroundColor: palette.surfaceMuted,
        borderRadius: radius.sm,
        padding: 8,
    },
    macroVal: {
        fontSize: 13.5,
        fontWeight: "800",
        color: palette.ink,
        marginTop: 2,
    },
    benchBox: {
        marginTop: 10,
        padding: 10,
        borderRadius: radius.sm,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    benchText: {
        fontSize: 12,
        color: palette.primaryDark,
        lineHeight: 17,
    },
    benchStrong: {
        fontWeight: "800",
    },
    weatherRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 6,
    },
    weatherTemp: {
        fontSize: 26,
        fontWeight: "800",
        color: palette.primary,
    },
    weatherLabel: {
        fontSize: 13.5,
        fontWeight: "800",
        color: palette.ink,
    },
    weatherMeta: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    weatherAdvice: {
        fontSize: 11.5,
        color: palette.inkMuted,
        lineHeight: 16,
    },
});
