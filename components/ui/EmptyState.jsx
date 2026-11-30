import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius, spacing } from "../../styles/theme";
import AnimatedPressable from "./AnimatedPressable";

export default function EmptyState({
    icon = "leaf-outline",
    title = "Nenhum registro encontrado",
    subtitle = "Toque no botão abaixo para adicionar o primeiro item.",
    actionLabel,
    onAction,
}) {
    return (
        <View style={styles.container}>
            <View style={styles.iconCircle}>
                <Ionicons name={icon} size={36} color={palette.primary} />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
            {actionLabel && onAction ? (
                <AnimatedPressable style={styles.cta} onPress={onAction} haptic>
                    <Ionicons name="add-circle-outline" size={18} color={palette.inkInverse} />
                    <Text style={styles.ctaText}>{actionLabel}</Text>
                </AnimatedPressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 28,
        paddingHorizontal: spacing.xl,
    },
    iconCircle: {
        width: 62,
        height: 62,
        borderRadius: radius.pill,
        backgroundColor: palette.primarySoft,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: spacing.md,
    },
    title: {
        fontSize: 18,
        fontWeight: "800",
        color: palette.ink,
        textAlign: "center",
        marginBottom: 6,
    },
    subtitle: {
        fontSize: 14,
        color: palette.inkSecondary,
        textAlign: "center",
        lineHeight: 20,
        maxWidth: 280,
    },
    cta: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: spacing.xl,
        backgroundColor: palette.primary,
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: radius.pill,
    },
    ctaText: {
        color: palette.inkInverse,
        fontSize: 14,
        fontWeight: "700",
    },
});
