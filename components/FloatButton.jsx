import { Ionicons } from "@expo/vector-icons";
import { floatButtonStyles } from "@/styles/app";
import AnimatedPressable from "./ui/AnimatedPressable";

export default function FloatButton({ onPress, iconName = "add" }) {
    return (
        <AnimatedPressable
            style={floatButtonStyles.buttonContainer}
            onPress={onPress}
            scaleTo={0.92}
            haptic
        >
            <Ionicons name={iconName} style={floatButtonStyles.iconButton} />
        </AnimatedPressable>
    );
}
