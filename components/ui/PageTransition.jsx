import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform } from "react-native";

const USE_NATIVE_DRIVER = Platform.OS !== "web";

/**
 * Envolve telas inteiras ou seções para criar uma transição fluida
 * de entrada (fade + slide-up suave) compatível com Android, iOS e Web.
 */
export function PageTransition({
    children,
    style,
    duration = 280,
    delay = 0,
    distance = 14,
    fill = true,
}) {
    const opacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(distance)).current;

    useEffect(() => {
        const anim = Animated.parallel([
            Animated.timing(opacity, {
                toValue: 1,
                duration,
                delay,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(translateY, {
                toValue: 0,
                duration,
                delay,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]);
        anim.start();
        return () => anim.stop();
    }, [opacity, translateY, duration, delay]);

    return (
        <Animated.View
            style={[
                fill ? { flex: 1 } : null,
                style,
                {
                    opacity,
                    transform: [{ translateY }],
                },
            ]}
        >
            {children}
        </Animated.View>
    );
}

/**
 * Anima cards em listas com pequeno escalonamento (stagger) limitado
 * para evitar atrasos longos em listas grandes.
 */
export function StaggeredItem({
    children,
    index = 0,
    stepDelay = 45,
    maxIndex = 6,
    style,
}) {
    const opacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(12)).current;

    useEffect(() => {
        const delay = Math.min(index, maxIndex) * stepDelay;
        const anim = Animated.parallel([
            Animated.timing(opacity, {
                toValue: 1,
                duration: 240,
                delay,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(translateY, {
                toValue: 0,
                duration: 260,
                delay,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]);
        anim.start();
        return () => anim.stop();
    }, [opacity, translateY, index, stepDelay, maxIndex]);

    return (
        <Animated.View
            style={[
                style,
                {
                    opacity,
                    transform: [{ translateY }],
                },
            ]}
        >
            {children}
        </Animated.View>
    );
}

export default PageTransition;
