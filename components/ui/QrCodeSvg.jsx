import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Rect } from "react-native-svg";
import QRCode from "qrcode";
import { palette, radius } from "../../styles/theme";

/**
 * Gera QR Code vetorial ISO/IEC 18004 100% offline usando `qrcode` + `react-native-svg`.
 * Escaneável por qualquer câmera de smartphone (Android, iOS e Web).
 */
export default function QrCodeSvg({
    value,
    size = 180,
    color = "#132119",
    backgroundColor = "#FFFFFF",
    quietZone = 2,
}) {
    const matrix = useMemo(() => {
        const clean = String(value || "").trim();
        if (!clean) return null;
        try {
            const qr = QRCode.create(clean, { errorCorrectionLevel: "M" });
            const count = qr.modules.size;
            const cells = [];
            for (let r = 0; r < count; r++) {
                for (let c = 0; c < count; c++) {
                    if (qr.modules.get(r, c)) {
                        cells.push({ r, c });
                    }
                }
            }
            return { count, cells };
        } catch (err) {
            console.warn("QrCodeSvg generation error:", err);
            return null;
        }
    }, [value]);

    if (!matrix) {
        return (
            <View style={[styles.fallback, { width: size, height: size }]}>
                <Text style={styles.fallbackText}>QR indisponível</Text>
            </View>
        );
    }

    const totalModules = matrix.count + quietZone * 2;

    return (
        <View
            style={[
                styles.wrapper,
                { width: size + 16, height: size + 16, backgroundColor },
            ]}
        >
            <Svg
                width={size}
                height={size}
                viewBox={`0 0 ${totalModules} ${totalModules}`}
            >
                <Rect
                    x={0}
                    y={0}
                    width={totalModules}
                    height={totalModules}
                    fill={backgroundColor}
                />
                {matrix.cells.map(({ r, c }) => (
                    <Rect
                        key={`${r}-${c}`}
                        x={c + quietZone}
                        y={r + quietZone}
                        width={1.02}
                        height={1.02}
                        fill={color}
                    />
                ))}
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        padding: 8,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.border,
        alignItems: "center",
        justifyContent: "center",
    },
    fallback: {
        borderRadius: radius.md,
        backgroundColor: palette.surfaceMuted,
        alignItems: "center",
        justifyContent: "center",
    },
    fallbackText: {
        fontSize: 12,
        color: palette.inkMuted,
        fontWeight: "600",
    },
});
