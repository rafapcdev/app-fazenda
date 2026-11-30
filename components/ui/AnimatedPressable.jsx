import React, { useRef } from "react";
import { Animated, Pressable, Platform } from "react-native";

function triggerLightHaptic() {
    if (Platform.OS === "web") return;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Haptics = require("expo-haptics");
        Haptics?.impactAsync?.(Haptics.ImpactFeedbackStyle?.Light);
    } catch {
        // Opcional: ignora se haptics não estiver disponível
    }
}

export default function AnimatedPressable({
    children,
    onPress,
    style,
    scaleTo = 0.97,
    haptic = false,
    disabled = false,
    ...rest
}) {
    const scaleAnim = useRef(new Animated.Value(1)).current;

    function handlePressIn() {
        Animated.spring(scaleAnim, {
            toValue: scaleTo,
            useNativeDriver: true,
            speed: 35,
            bounciness: 4,
        }).start();
    }

    function handlePressOut() {
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: true,
            speed: 25,
            bounciness: 6,
        }).start();
    }

    function handlePress(e) {
        if (haptic) triggerLightHaptic();
        onPress?.(e);
    }

    return (
        <Pressable
            onPress={handlePress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={disabled}
            {...rest}
        >
            <Animated.View
                style={[
                    style,
                    {
                        transform: [{ scale: scaleAnim }],
                        opacity: disabled ? 0.55 : 1,
                    },
                ]}
            >
                {children}
            </Animated.View>
        </Pressable>
    );
}
