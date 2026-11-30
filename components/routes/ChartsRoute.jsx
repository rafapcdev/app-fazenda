import { View, Text, Dimensions, ScrollView, StyleSheet } from "react-native";
import { BarChart } from "react-native-chart-kit";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { calculateReproductiveMetrics } from "../../functions/app";
import EmptyState from "../ui/EmptyState";
import Badge from "../ui/Badge";

function ChartsRoute({ filteredAnimals }) {
    const { width } = Dimensions.get("window");

    if (!filteredAnimals || filteredAnimals.length === 0) {
        return (
            <View style={appStyles.container}>
                <EmptyState
                    icon="bar-chart-outline"
                    title="Sem dados para gráficos"
                    subtitle="Cadastre matrizes e registros reprodutivos para visualizar o funil do plantel."
                />
            </View>
        );
    }

    const metrics = calculateReproductiveMetrics(filteredAnimals);

    const chartData = {
        labels: ["Matrizes", "Em Cio", "Cobertas", "Prenhas"],
        datasets: [
            {
                data: [metrics.totalFemeas, metrics.cio, metrics.inseminacao, metrics.prenha],
            },
        ],
    };

    return (
        <ScrollView
            style={appStyles.container}
            contentContainerStyle={{ paddingBottom: 36 }}
            showsVerticalScrollIndicator={false}
        >
            <View style={styles.chartCard}>
                <Text style={styles.title}>Funil Reprodutivo das Matrizes</Text>
                <Text style={styles.subtitle}>
                    Acompanhe a evolução das fêmeas do plantel em cada etapa reprodutiva
                </Text>

                <View style={styles.badgesRow}>
                    <Badge label={`Total: ${metrics.total}`} variant="neutral" />
                    <Badge label={`Fêmeas: ${metrics.totalFemeas}`} variant="primary" />
                    <Badge label={`Machos: ${metrics.totalMachos}`} variant="info" />
                </View>

                <BarChart
                    data={chartData}
                    width={Math.max(width - 64, 260)}
                    height={230}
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
                        barPercentage: 0.58,
                        propsForBackgroundLines: {
                            strokeDasharray: "4",
                            stroke: palette.border,
                        },
                    }}
                    style={styles.chart}
                />
            </View>
        </ScrollView>
    );
}

export default ChartsRoute;

const styles = StyleSheet.create({
    chartCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    title: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
    },
    subtitle: {
        fontSize: 13,
        color: palette.inkSecondary,
        marginTop: 4,
        marginBottom: spacing.md,
    },
    badgesRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: spacing.lg,
    },
    chart: {
        borderRadius: radius.md,
        marginLeft: -8,
    },
});
