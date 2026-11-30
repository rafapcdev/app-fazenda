import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius, shadows, spacing } from "../../styles/theme";
import {
    openWhatsApp,
    sendEmail,
    getCriadouroTipoInfo,
    getSpeciesInfo,
} from "../../functions/app";
import AnimatedPressable from "../ui/AnimatedPressable";
import Badge from "../ui/Badge";

const FarmCard = React.memo(function FarmCard({
    farm,
    animalCount = 0,
    onPress,
    onEdit,
    onDelete,
}) {
    const tipoInfo = getCriadouroTipoInfo(farm.tipoCriadouro);
    const speciesInfo = getSpeciesInfo(farm.especiePadrao || tipoInfo.defaultSpecies);

    return (
        <AnimatedPressable
            style={styles.card}
            onPress={() => onPress?.(farm.id)}
            scaleTo={0.985}
            haptic
        >
            <View style={styles.header}>
                <View
                    style={[
                        styles.iconTile,
                        {
                            backgroundColor: tipoInfo.accentBg,
                            borderColor: `${tipoInfo.accentColor}30`,
                        },
                    ]}
                >
                    <Ionicons
                        name={tipoInfo.icon}
                        size={22}
                        color={tipoInfo.accentColor}
                    />
                </View>

                <View style={styles.titleBlock}>
                    <View style={styles.titleRow}>
                        <Text style={styles.title} numberOfLines={1}>
                            {farm.nome}
                        </Text>
                    </View>
                    <View style={styles.metaLine}>
                        <View
                            style={[
                                styles.typeChip,
                                { backgroundColor: tipoInfo.accentBg },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.typeChipText,
                                    { color: tipoInfo.accentColor },
                                ]}
                            >
                                {tipoInfo.shortLabel}
                            </Text>
                        </View>
                        <Text style={styles.speciesHint} numberOfLines={1}>
                            {speciesInfo.label}
                        </Text>
                    </View>
                </View>

                <View style={styles.rightMeta}>
                    <Badge
                        label={`${animalCount} ${animalCount === 1 ? "animal" : "animais"}`}
                        icon="paw-outline"
                        variant="primary"
                    />
                    <Ionicons name="chevron-forward" size={18} color={palette.inkMuted} />
                </View>
            </View>

            <View style={styles.infoList}>
                {farm.proprietario ? (
                    <View style={styles.infoRow}>
                        <Ionicons name="person-outline" size={15} color={palette.inkMuted} />
                        <Text style={styles.infoText} numberOfLines={1}>
                            Responsável: {farm.proprietario}
                        </Text>
                    </View>
                ) : null}

                {farm.endereco ? (
                    <View style={styles.infoRow}>
                        <Ionicons name="location-outline" size={15} color={palette.inkMuted} />
                        <Text style={styles.infoText} numberOfLines={1}>
                            {farm.endereco}
                        </Text>
                    </View>
                ) : null}

                {farm.telefone ? (
                    <View style={styles.infoRow}>
                        <Ionicons name="call-outline" size={15} color={palette.inkMuted} />
                        <Text style={styles.infoText}>{farm.telefone}</Text>
                    </View>
                ) : null}
            </View>

            <View style={styles.divider} />

            <View style={styles.actionsRow}>
                <View style={styles.contactGroup}>
                    <TouchableOpacity
                        style={[styles.contactPill, { backgroundColor: palette.whatsappSoft }]}
                        onPress={() => openWhatsApp(farm.telefone)}
                        activeOpacity={0.75}
                    >
                        <Ionicons name="logo-whatsapp" size={16} color={palette.whatsapp} />
                        <Text style={[styles.contactText, { color: palette.whatsapp }]}>
                            WhatsApp
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.contactPill, { backgroundColor: palette.emailSoft }]}
                        onPress={() => sendEmail(farm.email)}
                        activeOpacity={0.75}
                    >
                        <Ionicons name="mail-outline" size={16} color={palette.email} />
                        <Text style={[styles.contactText, { color: palette.email }]}>E-mail</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.crudGroup}>
                    <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: palette.warningSoft }]}
                        onPress={() => onEdit?.(farm)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="pencil-outline" size={17} color={palette.warning} />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: palette.dangerSoft }]}
                        onPress={() => onDelete?.(farm.id)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="trash-outline" size={17} color={palette.danger} />
                    </TouchableOpacity>
                </View>
            </View>
        </AnimatedPressable>
    );
});

export default FarmCard;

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
    header: {
        flexDirection: "row",
        alignItems: "center",
    },
    iconTile: {
        width: 46,
        height: 46,
        borderRadius: radius.md,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
        marginRight: spacing.md,
    },
    titleBlock: {
        flex: 1,
        marginRight: 8,
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    title: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
    },
    metaLine: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 4,
    },
    typeChip: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: radius.pill,
    },
    typeChipText: {
        fontSize: 11,
        fontWeight: "800",
    },
    speciesHint: {
        fontSize: 12,
        color: palette.inkMuted,
        fontWeight: "600",
        flex: 1,
    },
    rightMeta: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    infoList: {
        marginTop: spacing.md,
        gap: 5,
    },
    infoRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    infoText: {
        fontSize: 13,
        color: palette.inkSecondary,
        flex: 1,
    },
    divider: {
        height: 1,
        backgroundColor: palette.surfaceMuted,
        marginVertical: spacing.md,
    },
    actionsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    contactGroup: {
        flexDirection: "row",
        gap: 8,
    },
    contactPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    contactText: {
        fontSize: 12,
        fontWeight: "700",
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
});
