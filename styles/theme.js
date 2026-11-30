import { Platform } from "react-native";

export const palette = {
    // Brand — Verde Floresta Agritech (alto contraste sob luz solar)
    primary: "#1F5E3B",
    primaryLight: "#2E7D4F",
    primaryDark: "#144028",
    primarySoft: "#E7F4EC",
    primaryBorder: "#B9DEC8",

    // Surfaces
    canvas: "#F5F7F4",
    surface: "#FFFFFF",
    surfaceMuted: "#EEF2EC",
    border: "#DCE5DC",
    borderStrong: "#C3D1C4",

    // Typography
    ink: "#14221A",
    inkSecondary: "#4B5E53",
    inkMuted: "#7A8E82",
    inkInverse: "#FFFFFF",

    // Semantics
    success: "#1F7A47",
    successSoft: "#E6F6EC",
    warning: "#C97A00",
    warningSoft: "#FEF3DC",
    info: "#0369A1",
    infoSoft: "#E0F2FE",
    danger: "#C93535",
    dangerSoft: "#FDECEC",

    // Species / Accent
    whatsapp: "#1E8E4E",
    whatsappSoft: "#E6F7ED",
    email: "#2563EB",
    emailSoft: "#E8F0FE",
    overlay: "rgba(15, 29, 21, 0.55)",
};

export const spacing = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 28,
};

export const radius = {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 22,
    pill: 999,
};

export const shadows = {
    card: Platform.select({
        web: { boxShadow: "0px 3px 10px rgba(20, 34, 26, 0.08)" },
        default: {
            shadowColor: "#14221A",
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.07,
            shadowRadius: 8,
            elevation: 3,
        },
    }),
    floating: Platform.select({
        web: { boxShadow: "0px 6px 16px rgba(20, 64, 40, 0.24)" },
        default: {
            shadowColor: "#144028",
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.24,
            shadowRadius: 12,
            elevation: 7,
        },
    }),
    modal: Platform.select({
        web: { boxShadow: "0px 10px 28px rgba(0, 0, 0, 0.22)" },
        default: {
            shadowColor: "#000000",
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.2,
            shadowRadius: 20,
            elevation: 12,
        },
    }),
};

export const typography = {
    h1: { fontSize: 26, fontWeight: "800", color: palette.ink, letterSpacing: -0.4 },
    h2: { fontSize: 20, fontWeight: "700", color: palette.ink, letterSpacing: -0.2 },
    h3: { fontSize: 17, fontWeight: "700", color: palette.ink },
    body: { fontSize: 15, fontWeight: "400", color: palette.ink },
    bodyMedium: { fontSize: 15, fontWeight: "600", color: palette.ink },
    caption: { fontSize: 13, fontWeight: "500", color: palette.inkSecondary },
    micro: { fontSize: 12, fontWeight: "600", color: palette.inkMuted },
};
