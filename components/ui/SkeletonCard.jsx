import React, { useEffect, useRef } from "react";
import { View, Animated, StyleSheet } from "react-native";
import { palette, radius, shadows, spacing } from "../../styles/theme";

function SkeletonCardItem({ opacity }) {
    return (
        <Animated.View style={[styles.card, { opacity }]}>
            <View style={styles.headerRow}>
                <View style={styles.avatar} />
                <View style={styles.headerText}>
                    <View style={[styles.line, { width: "62%", height: 16 }]} />
                    <View style={[styles.line, { width: "38%", height: 12, marginTop: 8 }]} />
                </View>
            </View>
            <View style={styles.pillsRow}>
                <View style={[styles.pill, { width: 78 }]} />
                <View style={[styles.pill, { width: 92 }]} />
                <View style={[styles.pill, { width: 64 }]} />
            </View>
            <View style={[styles.line, { width: "85%", height: 12, marginTop: 12 }]} />
            <View style={[styles.line, { width: "55%", height: 12, marginTop: 8 }]} />
        </Animated.View>
    );
}

export default function SkeletonList({ count = 4 }) {
    const pulse = useRef(new Animated.Value(0.45)).current;

    useEffect(() => {
        const anim = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, {
                    toValue: 0.95,
                    duration: 750,
                    useNativeDriver: true,
                }),
                Animated.timing(pulse, {
                    toValue: 0.45,
                    duration: 750,
                    useNativeDriver: true,
                }),
            ])
        );
        anim.start();
        return () => anim.stop();
    }, [pulse]);

    return (
        <View style={styles.wrapper}>
            {Array.from({ length: count }).map((_, idx) => (
                <SkeletonCardItem key={idx} opacity={pulse} />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        paddingTop: spacing.sm,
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
    headerRow: {
        flexDirection: "row",
        alignItems: "center",
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: radius.md,
        backgroundColor: palette.surfaceMuted,
        marginRight: spacing.md,
    },
    headerText: {
        flex: 1,
    },
    line: {
        backgroundColor: palette.surfaceMuted,
        borderRadius: 6,
    },
    pillsRow: {
        flexDirection: "row",
        gap: 8,
        marginTop: 14,
    },
    pill: {
        height: 24,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
    },
});
