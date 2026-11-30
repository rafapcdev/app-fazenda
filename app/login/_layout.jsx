import { Stack } from "expo-router";
import { headerStyles, palette } from "@/styles/app";

export default function LoginLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                statusBarBackgroundColor: headerStyles.statusbar.backgroundColor,
                animation: "fade",
                animationDuration: 240,
                contentStyle: { backgroundColor: palette.canvas },
            }}
        />
    );
}
