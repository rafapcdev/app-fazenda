import { StyleSheet } from "react-native";
import { palette, radius, shadows, spacing } from "./theme";

export { palette, spacing, radius, shadows } from "./theme";

export const headerStyles = StyleSheet.create({
    header: {
        backgroundColor: palette.primary,
        color: palette.inkInverse,
    },
    statusbar: {
        backgroundColor: palette.primaryDark,
    },
    logout: {
        customTouchableStyle: {
            backgroundColor: "rgba(255, 255, 255, 0.16)",
            borderRadius: radius.pill,
            paddingVertical: 6,
            paddingHorizontal: 12,
            marginTop: 0,
            marginRight: 4,
            borderWidth: 1,
            borderColor: "rgba(255, 255, 255, 0.28)",
        },
        customButtonStyle: {
            color: palette.inkInverse,
            fontSize: 13,
            fontWeight: "700",
        },
    },
});

export const appStyles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: palette.canvas,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
    },
    centeredContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: palette.canvas,
        paddingHorizontal: spacing.xl,
    },
    customTouchableStyleCancel: {
        backgroundColor: palette.surface,
        borderWidth: 1.5,
        borderColor: palette.borderStrong,
        flex: 1,
    },
    customButtonStyleCancel: {
        color: palette.inkSecondary,
        fontSize: 15,
        fontWeight: "700",
        textAlign: "center",
    },
    customTouchableStyleSubmit: {
        backgroundColor: palette.primary,
        flex: 1,
    },
    customButtonStyleSubmit: {
        color: palette.inkInverse,
        fontSize: 15,
        fontWeight: "700",
        textAlign: "center",
    },
    modalActionsButtons: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginTop: spacing.xl,
        gap: spacing.md,
    },
    // Modals (Bottom-sheet / Card moderno)
    modalOverlay: {
        flex: 1,
        backgroundColor: palette.overlay,
        justifyContent: "flex-end",
    },
    modalContent: {
        backgroundColor: palette.surface,
        borderTopLeftRadius: radius.xl,
        borderTopRightRadius: radius.xl,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.md,
        paddingBottom: spacing.xxl,
        width: "100%",
        maxWidth: 620,
        alignSelf: "center",
        maxHeight: "90%",
        ...shadows.modal,
    },
    modalHandle: {
        width: 44,
        height: 5,
        borderRadius: radius.pill,
        backgroundColor: palette.borderStrong,
        alignSelf: "center",
        marginBottom: spacing.md,
    },
    modalHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.lg,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: "800",
        color: palette.ink,
        letterSpacing: -0.3,
    },
    fieldLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.inkSecondary,
        marginBottom: 6,
        marginTop: 2,
    },
    inputContainer: {
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1.5,
        borderColor: palette.border,
        borderRadius: radius.md,
        backgroundColor: palette.surface,
        paddingHorizontal: spacing.md,
        marginBottom: spacing.md,
        minHeight: 50,
    },
    inputContainerFocused: {
        borderColor: palette.primaryLight,
        backgroundColor: "#FBFEFC",
    },
    inputIcon: {
        marginRight: spacing.sm,
    },
    input: {
        flex: 1,
        height: 48,
        fontSize: 15,
        color: palette.ink,
        paddingHorizontal: 4,
    },
    pickerContainer: {
        borderWidth: 1.5,
        borderColor: palette.border,
        borderRadius: radius.md,
        backgroundColor: palette.surface,
        marginBottom: spacing.md,
        overflow: "hidden",
    },
});

export const floatButtonStyles = StyleSheet.create({
    buttonContainer: {
        position: "absolute",
        bottom: 24,
        right: 20,
        backgroundColor: palette.primary,
        borderRadius: radius.pill,
        width: 60,
        height: 60,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 20,
        ...shadows.floating,
    },
    iconButton: {
        fontSize: 28,
        color: palette.inkInverse,
    },
});

export const cardStyles = StyleSheet.create({
    card: {
        backgroundColor: palette.surface,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: palette.border,
        width: "100%",
        ...shadows.card,
    },
    cardIcons: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        width: "100%",
        marginBottom: spacing.sm,
    },
    cardIconsGroup: {
        flexDirection: "row",
        gap: 12,
    },
    cardWhatsappIcon: {
        fontSize: 22,
        color: palette.whatsapp,
    },
    cardEmailIcon: {
        fontSize: 22,
        color: palette.email,
    },
    cardEditIcon: {
        fontSize: 20,
        color: palette.warning,
    },
    cardDeletIcon: {
        fontSize: 20,
        color: palette.danger,
    },
    cardTitle: {
        justifyContent: "center",
        alignItems: "flex-start",
        marginBottom: 4,
    },
    cardTitleText: {
        fontSize: 18,
        fontWeight: "800",
        color: palette.ink,
    },
    cardText: {
        fontSize: 14,
        color: palette.inkSecondary,
        marginBottom: 4,
        lineHeight: 20,
    },
});

export const tabViewStyles = StyleSheet.create({
    indicatorStyle: {
        backgroundColor: palette.inkInverse,
        height: 3,
        borderRadius: 2,
    },
    tabBarStyle: {
        backgroundColor: palette.primary,
        elevation: 2,
    },
    labelStyle: {
        color: palette.inkInverse,
        fontWeight: "700",
        fontSize: 13,
        textTransform: "none",
    },
});

export const buttonStatusAnimalStyle = {
    customTouchableStyle: {
        backgroundColor: palette.primarySoft,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
        flex: 1,
    },
    customButtonStyle: {
        color: palette.primaryDark,
        fontSize: 14,
        fontWeight: "700",
        textAlign: "center",
    },
};

export const colors = {
    inputIcon: palette.primaryLight,
    ...palette,
};
