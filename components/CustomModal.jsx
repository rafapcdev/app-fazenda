import {
    Modal,
    View,
    Text,
    KeyboardAvoidingView,
    ScrollView,
    Platform,
    TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { appStyles, palette } from "@/styles/app";

export default function CustomModal({
    modalVisible,
    setModalVisible,
    modalTitle,
    visible,
    onClose,
    title,
    children,
    footer,
    onRequestClose,
}) {
    const isVisible = modalVisible ?? visible ?? false;
    const resolvedTitle = modalTitle ?? title ?? "";

    function handleClose() {
        if (typeof setModalVisible === "function") {
            setModalVisible(false);
        }
        if (typeof onClose === "function") {
            onClose();
        }
        if (typeof onRequestClose === "function") {
            onRequestClose();
        }
    }

    return (
        <Modal
            visible={isVisible}
            transparent
            animationType="slide"
            onRequestClose={handleClose}
        >
            <KeyboardAvoidingView
                style={appStyles.modalOverlay}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <View style={appStyles.modalContent}>
                    <View style={appStyles.modalHandle} />
                    <View style={appStyles.modalHeaderRow}>
                        <Text style={appStyles.modalTitle}>{resolvedTitle}</Text>
                        <TouchableOpacity
                            onPress={handleClose}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            style={{
                                width: 34,
                                height: 34,
                                borderRadius: 999,
                                backgroundColor: palette.surfaceMuted,
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <Ionicons name="close" size={20} color={palette.inkSecondary} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        contentContainerStyle={{ paddingBottom: footer ? 12 : 4 }}
                    >
                        {children}
                    </ScrollView>
                    {footer ? (
                        <View
                            style={{
                                borderTopWidth: 1,
                                borderTopColor: palette.border,
                                paddingTop: 12,
                                marginTop: 4,
                            }}
                        >
                            {footer}
                        </View>
                    ) : null}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}
