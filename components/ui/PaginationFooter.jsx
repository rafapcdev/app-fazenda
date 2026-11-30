import React from "react";
import { View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius, spacing } from "../../styles/theme";
import AnimatedPressable from "./AnimatedPressable";

export default function PaginationFooter({
    showingCount,
    totalCount,
    hasMore,
    isLoadingMore,
    onLoadMore,
    itemLabel = "registros",
}) {
    if (totalCount === 0) return null;

    return (
        <View style={styles.footer}>
            <Text style={styles.counter}>
                Exibindo {showingCount} de {totalCount} {itemLabel}
            </Text>

            {isLoadingMore ? (
                <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={palette.primary} />
                    <Text style={styles.loadingText}>Carregando mais...</Text>
                </View>
            ) : hasMore ? (
                <AnimatedPressable style={styles.loadMoreBtn} onPress={onLoadMore} haptic>
                    <Ionicons name="chevron-down-circle-outline" size={16} color={palette.primary} />
                    <Text style={styles.loadMoreText}>Carregar mais</Text>
                </AnimatedPressable>
            ) : (
                <Text style={styles.endText}>Todos os registros carregados</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    footer: {
        alignItems: "center",
        paddingTop: spacing.sm,
        paddingBottom: 96,
        gap: 8,
    },
    counter: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    loadingRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 6,
    },
    loadingText: {
        fontSize: 13,
        fontWeight: "600",
        color: palette.primary,
    },
    loadMoreBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: radius.pill,
    },
    loadMoreText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    endText: {
        fontSize: 12,
        color: palette.inkMuted,
    },
});
