import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius, shadows, spacing } from "../../styles/theme";
import { formatDate } from "../../functions/app";
import Badge from "../ui/Badge";

const RESULT_META = {
    positiva: { label: "Positiva (Prenha)", variant: "success", icon: "checkmark-circle-outline" },
    negativa: { label: "Negativa", variant: "danger", icon: "close-circle-outline" },
    pendente: { label: "Pendente", variant: "warning", icon: "time-outline" },
};

const InseminationCard = React.memo(function InseminationCard({
    item,
    sireLabel = "Reprodutor",
    onEdit,
    onDelete,
}) {
    const resultInfo = RESULT_META[item.resultado] || RESULT_META.pendente;
    const reprodutor = item.reprodutorUsado || item.touroUsadoInseminacao || "Não informado";

    return (
        <View style={styles.card}>
            <View style={styles.topRow}>
                <Badge
                    label={resultInfo.label}
                    icon={resultInfo.icon}
                    variant={resultInfo.variant}
                />

                <View style={styles.crudGroup}>
                    <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: palette.warningSoft }]}
                        onPress={() => onEdit?.(item)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="pencil-outline" size={17} color={palette.warning} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: palette.dangerSoft }]}
                        onPress={() => onDelete?.(item.id)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="trash-outline" size={17} color={palette.danger} />
                    </TouchableOpacity>
                </View>
            </View>

            {item.dataPrevisaoParto ? (
                <View style={styles.birthCallout}>
                    <Ionicons name="sparkles-outline" size={18} color={palette.primary} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.birthLabel}>PREVISÃO DE PARTO</Text>
                        <Text style={styles.birthDate}>{formatDate(item.dataPrevisaoParto)}</Text>
                    </View>
                </View>
            ) : null}

            <View style={styles.detailsGrid}>
                <View style={styles.detailRow}>
                    <Ionicons name="calendar-outline" size={15} color={palette.inkMuted} />
                    <Text style={styles.detailLabel}>Cobertura:</Text>
                    <Text style={styles.detailValue}>{formatDate(item.dataInseminacao) || "—"}</Text>
                </View>

                <View style={styles.detailRow}>
                    <Ionicons name="checkmark-done-outline" size={15} color={palette.inkMuted} />
                    <Text style={styles.detailLabel}>Confirmação:</Text>
                    <Text style={styles.detailValue}>{formatDate(item.dataConfirmacao) || "—"}</Text>
                </View>

                <View style={styles.detailRow}>
                    <Ionicons name="medical-outline" size={15} color={palette.inkMuted} />
                    <Text style={styles.detailLabel}>Tipo:</Text>
                    <Text style={styles.detailValue}>{item.tipoInseminacao || "—"}</Text>
                </View>

                <View style={styles.detailRow}>
                    <Ionicons name="paw-outline" size={15} color={palette.inkMuted} />
                    <Text style={styles.detailLabel}>{sireLabel}:</Text>
                    <Text style={styles.detailValue}>{reprodutor}</Text>
                </View>
            </View>
        </View>
    );
});

export default InseminationCard;

const styles = StyleSheet.create({
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    topRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.md,
    },
    crudGroup: {
        flexDirection: "row",
        gap: 8,
    },
    iconBtn: {
        width: 34,
        height: 34,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
    },
    birthCallout: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
    },
    birthLabel: {
        fontSize: 11,
        fontWeight: "800",
        color: palette.primaryDark,
        letterSpacing: 0.4,
    },
    birthDate: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.primary,
        marginTop: 1,
    },
    detailsGrid: {
        gap: 7,
    },
    detailRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    detailLabel: {
        fontSize: 13,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    detailValue: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
        flex: 1,
    },
});
