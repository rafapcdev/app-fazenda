import { Stack } from "expo-router";
import { AuthProvider } from "../contexts/AuthContext";
import AuthWrapper from "../components/AuthWrapper";
import LogoutButton from "../components/LogoutButton";
import { headerStyles, palette } from "@/styles/app";

export default function RootLayout() {
    return (
        <AuthProvider>
            <AuthWrapper>
                <Stack
                    screenOptions={{
                        headerShown: false,
                        headerTitleAlign: "center",
                        headerRight: () => <LogoutButton />,
                        headerStyle: headerStyles.header,
                        headerTintColor: headerStyles.header.color,
                        statusBarBackgroundColor: headerStyles.statusbar.backgroundColor,
                        animation: "slide_from_right",
                        animationDuration: 260,
                        gestureEnabled: true,
                        contentStyle: { backgroundColor: palette.canvas },
                    }}
                >
                    <Stack.Screen
                        name="login"
                        options={{ animation: "fade", animationDuration: 240 }}
                    />
                    <Stack.Screen
                        name="index"
                        options={{ animation: "fade", animationDuration: 240 }}
                    />
                    <Stack.Screen
                        name="animals"
                        options={{ animation: "slide_from_right", animationDuration: 260 }}
                    />
                    <Stack.Screen
                        name="inseminacao"
                        options={{ animation: "slide_from_right", animationDuration: 260 }}
                    />
                    <Stack.Screen
                        name="privacy"
                        options={{ animation: "slide_from_bottom", animationDuration: 280 }}
                    />
                    <Stack.Screen
                        name="loja"
                        options={{ animation: "slide_from_right", animationDuration: 260 }}
                    />
                    <Stack.Screen
                        name="mercado"
                        options={{ animation: "slide_from_right", animationDuration: 260 }}
                    />
                    <Stack.Screen
                        name="ferramentas"
                        options={{ animation: "slide_from_right", animationDuration: 260 }}
                    />
                    <Stack.Screen
                        name="assistente"
                        options={{ animation: "slide_from_right", animationDuration: 260 }}
                    />
                </Stack>
            </AuthWrapper>
        </AuthProvider>
    );
}
