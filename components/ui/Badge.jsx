import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius } from "../../styles/theme";

const VARIANTS = {
    primary: { bg: palette.primarySoft, text: palette.primaryDark, border: palette.primaryBorder },
    success: { bg: palette.successSoft, text: palette.success, border: "#B7E4C7" },
    warning: { bg: palette.warningSoft, text: palette.warning, border: "#F7D794" },
    info: { bg: palette.infoSoft, text: palette.info, border: "#BAE6FD" },
    danger: { bg: palette.dangerSoft, text: palette.danger, border: "#F5C2C2" },
    neutral: { bg: palette.surfaceMuted, text: palette.inkSecondary, border: palette.border },
};

export default function Badge({ label, icon, variant = "neutral", style }) {
    const theme = VARIANTS[variant] || VARIANTS.neutral;

    return (
        <View
            style={[
                styles.badge,
                { backgroundColor: theme.bg, borderColor: theme.border },
                style,
            ]}
        >
            {icon ? <Ionicons name={icon} size={13} color={theme.text} style={styles.icon} /> : null}
            <Text style={[styles.text, { color: theme.text }]} numberOfLines={1}>
                {label}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radius.pill,
        borderWidth: 1,
        alignSelf: "flex-start",
    },
    icon: {
        marginRight: 4,
    },
    text: {
        fontSize: 12,
        fontWeight: "700",
    },
});
