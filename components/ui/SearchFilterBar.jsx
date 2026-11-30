import React from "react";
import { View, TextInput, ScrollView, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, radius, spacing } from "../../styles/theme";
import AnimatedPressable from "./AnimatedPressable";

export default function SearchFilterBar({
    searchQuery,
    onSearchChange,
    placeholder = "Buscar...",
    chips = [],
    activeChip,
    onChipSelect,
}) {
    return (
        <View style={styles.wrapper}>
            <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={19} color={palette.inkMuted} />
                <TextInput
                    style={styles.input}
                    placeholder={placeholder}
                    placeholderTextColor={palette.inkMuted}
                    value={searchQuery}
                    onChangeText={onSearchChange}
                    returnKeyType="search"
                />
                {searchQuery?.length > 0 ? (
                    <TouchableOpacity
                        onPress={() => onSearchChange("")}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Ionicons name="close-circle" size={19} color={palette.inkMuted} />
                    </TouchableOpacity>
                ) : null}
            </View>

            {chips.length > 0 ? (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                >
                    {chips.map((chip) => {
                        const isActive = chip.id === activeChip;
                        return (
                            <AnimatedPressable
                                key={chip.id}
                                onPress={() => onChipSelect?.(chip.id)}
                                scaleTo={0.95}
                                style={[
                                    styles.chip,
                                    isActive ? styles.chipActive : styles.chipInactive,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        isActive ? styles.chipTextActive : styles.chipTextInactive,
                                    ]}
                                >
                                    {chip.label}
                                    {typeof chip.count === "number" ? ` (${chip.count})` : ""}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </ScrollView>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        marginBottom: spacing.md,
    },
    searchBox: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: palette.surface,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: palette.border,
        paddingHorizontal: spacing.md,
        height: 46,
        gap: 8,
    },
    input: {
        flex: 1,
        fontSize: 15,
        color: palette.ink,
    },
    chipsRow: {
        paddingTop: spacing.sm,
        gap: 8,
    },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: radius.pill,
        borderWidth: 1,
    },
    chipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    chipInactive: {
        backgroundColor: palette.surface,
        borderColor: palette.border,
    },
    chipText: {
        fontSize: 13,
        fontWeight: "700",
    },
    chipTextActive: {
        color: palette.inkInverse,
    },
    chipTextInactive: {
        color: palette.inkSecondary,
    },
});
