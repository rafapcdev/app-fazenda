import { useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { View, ActivityIndicator } from "react-native";
import { appStyles, palette } from "@/styles/app";

const PUBLIC_SEGMENTS = new Set(["login", "loja", "ferramentas", "assistente"]);

export default function AuthWrapper({ children }) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const segments = useSegments();
    const firstSegment = segments?.[0] || "";
    const isPublicRoute = PUBLIC_SEGMENTS.has(firstSegment);

    useEffect(() => {
        if (!loading && !user && !isPublicRoute) {
            router.replace("/login");
        }
    }, [user, loading, isPublicRoute, router]);

    if (loading && !isPublicRoute) {
        return (
            <View style={appStyles.centeredContainer}>
                <ActivityIndicator size="large" color={palette.primary} />
            </View>
        );
    }

    return children;
}
