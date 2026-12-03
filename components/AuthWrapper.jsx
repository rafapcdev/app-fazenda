import { useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { View, ActivityIndicator } from "react-native";
import { appStyles, palette } from "@/styles/app";
import SyncStatusBanner from './SyncStatusBanner';

const PUBLIC_SEGMENTS = new Set(["login", "loja", "ferramentas", "assistente", "mercado"]);

export default function AuthWrapper({ children }) {
    const { user, loading, syncState, syncNow } = useAuth();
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

    return <View style={{ flex: 1 }}>
        {user && <SyncStatusBanner
            isOnline={syncState?.status !== 'offline'}
            pendingCount={syncState?.pendingCount || 0}
            isSyncing={syncState?.status === 'syncing'}
            error={syncState?.status === 'error' ? syncState.message : undefined}
            onSyncPress={() => syncNow?.()}
        />}
        {children}
    </View>;
}
