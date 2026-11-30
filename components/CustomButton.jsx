import { Text, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AnimatedPressable from "./ui/AnimatedPressable";
import { palette, radius } from "../styles/theme";

export default function CustomButton({
    onPress,
    onPressIn,
    buttonText,
    icon,
    iconColor,
    customTouchableStyle,
    customButtonStyle,
    disabled = false,
}) {
    return (
        <AnimatedPressable
            style={[styles.button, customTouchableStyle]}
            onPress={onPress}
            onPressIn={onPressIn}
            disabled={disabled}
            haptic
        >
            <View style={styles.content}>
                {icon ? (
                    <Ionicons
                        name={icon}
                        size={18}
                        color={iconColor || customButtonStyle?.color || palette.inkInverse}
                        style={{ marginRight: 6 }}
                    />
                ) : null}
                <Text style={[styles.buttonText, customButtonStyle]}>{buttonText}</Text>
            </View>
        </AnimatedPressable>
    );
}

const styles = StyleSheet.create({
    button: {
        backgroundColor: palette.primary,
        paddingVertical: 13,
        paddingHorizontal: 16,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 6,
    },
    content: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
    },
    buttonText: {
        fontSize: 15,
        fontWeight: "700",
        color: palette.inkInverse,
    },
});
