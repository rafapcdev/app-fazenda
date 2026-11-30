import { Platform, Alert } from "react-native";

export function AlertMessage(message, title = "Aviso") {
    const text = typeof message === "string" ? message : message?.message || String(message);

    if (Platform.OS === "android" || Platform.OS === "ios") {
        Alert.alert(title, text);
    } else if (typeof window !== "undefined" && typeof window.alert === "function") {
        window.alert(`${title}: ${text}`);
    }
}

export function ConfirmAction(title, message, onConfirm) {
    if (Platform.OS === "android" || Platform.OS === "ios") {
        Alert.alert(title, message, [
            { text: "Cancelar", style: "cancel" },
            { text: "Confirmar", style: "destructive", onPress: onConfirm },
        ]);
    } else if (typeof window !== "undefined" && typeof window.confirm === "function") {
        if (window.confirm(`${title}\n\n${message}`)) {
            onConfirm();
        }
    } else {
        onConfirm();
    }
}
