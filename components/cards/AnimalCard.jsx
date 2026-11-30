import React from "react";
import { View, Text, TouchableOpacity, Image, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius, shadows, spacing } from "../../styles/theme";
import {
    formatDate,
    getSpeciesInfo,
    isSisbovSpecies,
    resolveFarmCriadouroInfo,
} from "../../functions/app";
import {
    calculateAnimalGMD,
    formatDecimalBR,
    getFaseLabel,
    weightToArrobas,
} from "../../functions/livestock";
import AnimatedPressable from "../ui/AnimatedPressable";
import Badge from "../ui/Badge";

const AnimalCard = React.memo(function AnimalCard({
    animal,
    onEdit,
    onDelete,
    onOpenReproduction,
    onQuickWeigh,
    onQuickMove,
    onInspect,
}) {
    const species = getSpeciesInfo(animal.especie);
    const speciesCriadouro = resolveFarmCriadouroInfo({ especiePadrao: animal.especie });
    const showArroba = isSisbovSpecies(animal.especie);
    const phaseLabel =
        speciesCriadouro.phaseLabels?.[animal.fase || "cria"] || getFaseLabel(animal.fase);
    const isFemale = animal.sexo !== "M";
    const insemCount = Array.isArray(animal.inseminacao) ? animal.inseminacao.length : 0;
    const gmd = calculateAnimalGMD(animal);
    const arrobas = weightToArrobas(animal.peso || 0, 50);

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                {animal.fotoUri ? (
                    <Image source={{ uri: animal.fotoUri }} style={styles.avatarPhoto} />
                ) : (
                    <View
                        style={[
                            styles.iconTile,
                            {
                                backgroundColor: isFemale ? palette.primarySoft : palette.infoSoft,
                                borderColor: isFemale ? palette.primaryBorder : "#BAE6FD",
                            },
                        ]}
                    >
                        <Ionicons
                            name={isFemale ? "female-outline" : "male-outline"}
                            size={21}
                            color={isFemale ? palette.primary : palette.info}
                        />
                    </View>
                )}

                <View style={styles.titleBlock}>
                    <View style={styles.nameRow}>
                        <Text style={styles.title} numberOfLines={1}>
                            {animal.nome}
                        </Text>
                        {animal.brinco ? (
                            <Text style={styles.brincoTag}>#{animal.brinco}</Text>
                        ) : null}
                    </View>
                    <Text style={styles.subtitle} numberOfLines={1}>
                        {species.label}
                        {animal.raca ? ` • ${animal.raca}` : ""}
                    </Text>
                </View>

                <View style={styles.crudGroup}>
                    <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: palette.warningSoft }]}
                        onPress={() => onEdit?.(animal)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="pencil-outline" size={17} color={palette.warning} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: palette.dangerSoft }]}
                        onPress={() => onDelete?.(animal.id)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                        <Ionicons name="trash-outline" size={17} color={palette.danger} />
                    </TouchableOpacity>
                </View>
            </View>

            <View style={styles.badgesRow}>
                <Badge
                    label={phaseLabel}
                    icon="layers-outline"
                    variant="primary"
                />
                <Badge
                    label={animal.pasto || speciesCriadouro.defaultLocation}
                    icon="map-outline"
                    variant="neutral"
                />
                {showArroba && animal.sisbov ? (
                    <Badge
                        label={`SISBOV ${animal.sisbov}`}
                        icon="barcode-outline"
                        variant="info"
                    />
                ) : null}
                {animal.codigoEms ? (
                    <Badge
                        label={`EMS ${animal.codigoEms}`}
                        icon="sparkles-outline"
                        variant="primary"
                    />
                ) : null}
                {(animal.historicoDoencas?.length || 0) + (animal.historicoMedicamentos?.length || 0) >
                0 ? (
                    <Badge
                        label={`Prontuário (${
                            (animal.historicoDoencas?.length || 0) +
                            (animal.historicoMedicamentos?.length || 0)
                        })`}
                        icon="medkit-outline"
                        variant="info"
                    />
                ) : null}
                {gmd !== null ? (
                    <Badge
                        label={`GMD ${gmd >= 0 ? "+" : ""}${formatDecimalBR(gmd, 2)} kg/d`}
                        icon="trending-up-outline"
                        variant={gmd >= 0 ? "success" : "danger"}
                    />
                ) : null}
                {isFemale && animal.cio ? (
                    <Badge
                        label={`Em Cio${animal.dataCio ? ` • ${formatDate(animal.dataCio)}` : ""}`}
                        icon="flame-outline"
                        variant="warning"
                    />
                ) : null}
                {isFemale && animal.prenha ? (
                    <Badge
                        label={`Prenha${animal.dataPrenha ? ` • ${formatDate(animal.dataPrenha)}` : ""}`}
                        icon="heart-outline"
                        variant="success"
                    />
                ) : null}
            </View>

            <View style={styles.metricsGrid}>
                <View style={styles.metricCell}>
                    <Ionicons name="calendar-outline" size={15} color={palette.inkMuted} />
                    <View>
                        <Text style={styles.metricLabel}>Nascimento</Text>
                        <Text style={styles.metricValue}>
                            {formatDate(animal.dataNacimento) || "—"}
                        </Text>
                    </View>
                </View>

                <View style={styles.metricCell}>
                    <Ionicons name="barbell-outline" size={15} color={palette.inkMuted} />
                    <View>
                        <Text style={styles.metricLabel}>
                            {showArroba ? "Peso / @" : "Peso atual"}
                        </Text>
                        <Text style={styles.metricValue}>
                            {animal.peso
                                ? showArroba
                                    ? `${animal.peso} kg (${formatDecimalBR(arrobas, 1)}@)`
                                    : `${animal.peso} kg`
                                : "—"}
                        </Text>
                    </View>
                </View>
            </View>

            {animal.obs ? (
                <View style={styles.obsBox}>
                    <Ionicons name="document-text-outline" size={14} color={palette.inkMuted} />
                    <Text style={styles.obsText} numberOfLines={2}>
                        {animal.obs}
                    </Text>
                </View>
            ) : null}

            <View style={styles.quickActionsRow}>
                {onInspect ? (
                    <AnimatedPressable
                        style={styles.quickPill}
                        onPress={() => onInspect(animal)}
                        scaleTo={0.96}
                        haptic
                    >
                        <Ionicons name="medkit-outline" size={15} color={palette.success} />
                        <Text style={[styles.quickPillText, { color: palette.success }]}>
                            Prontuário & IA
                        </Text>
                    </AnimatedPressable>
                ) : null}

                {onQuickWeigh ? (
                    <AnimatedPressable
                        style={styles.quickPill}
                        onPress={() => onQuickWeigh(animal)}
                        scaleTo={0.96}
                        haptic
                    >
                        <Ionicons name="scale-outline" size={15} color={palette.primary} />
                        <Text style={styles.quickPillText}>Pesar</Text>
                    </AnimatedPressable>
                ) : null}

                {onQuickMove ? (
                    <AnimatedPressable
                        style={styles.quickPill}
                        onPress={() => onQuickMove(animal)}
                        scaleTo={0.96}
                        haptic
                    >
                        <Ionicons name="swap-horizontal-outline" size={15} color={palette.info} />
                        <Text style={[styles.quickPillText, { color: palette.info }]}>
                            Movimentar
                        </Text>
                    </AnimatedPressable>
                ) : null}

                {isFemale ? (
                    <AnimatedPressable
                        style={styles.reproButton}
                        onPress={() => onOpenReproduction?.(animal.id)}
                        scaleTo={0.96}
                        haptic
                    >
                        <Ionicons name="git-branch-outline" size={15} color={palette.inkInverse} />
                        <Text style={styles.reproText}>
                            Reprodução{insemCount > 0 ? ` (${insemCount})` : ""}
                        </Text>
                    </AnimatedPressable>
                ) : null}
            </View>
        </View>
    );
});

export default AnimalCard;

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
        width: 42,
        height: 42,
        borderRadius: radius.md,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
        marginRight: spacing.md,
    },
    avatarPhoto: {
        width: 46,
        height: 46,
        borderRadius: radius.md,
        marginRight: spacing.md,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
    },
    titleBlock: {
        flex: 1,
        marginRight: 8,
    },
    nameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    title: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
        flexShrink: 1,
    },
    brincoTag: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.primaryDark,
        backgroundColor: palette.primarySoft,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    subtitle: {
        fontSize: 13,
        color: palette.inkSecondary,
        marginTop: 2,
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
    badgesRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginTop: spacing.md,
    },
    metricsGrid: {
        flexDirection: "row",
        gap: spacing.md,
        marginTop: spacing.md,
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: palette.surfaceMuted,
    },
    metricCell: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    metricLabel: {
        fontSize: 11,
        fontWeight: "600",
        color: palette.inkMuted,
        textTransform: "uppercase",
    },
    metricValue: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
    },
    obsBox: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 6,
        marginTop: spacing.sm,
        paddingHorizontal: 4,
    },
    obsText: {
        fontSize: 13,
        color: palette.inkSecondary,
        flex: 1,
        lineHeight: 18,
    },
    quickActionsRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginTop: spacing.md,
    },
    quickPill: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: palette.surfaceMuted,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: radius.md,
        paddingVertical: 9,
        paddingHorizontal: 12,
    },
    quickPillText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    reproButton: {
        flex: 1,
        minWidth: 120,
        backgroundColor: palette.primary,
        borderRadius: radius.md,
        paddingVertical: 9,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    reproText: {
        color: palette.inkInverse,
        fontSize: 13,
        fontWeight: "700",
    },
});
