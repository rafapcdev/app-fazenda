import { Stack } from "expo-router";
import { headerStyles, palette } from "../../styles/app";

export default function PrivacyLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: true,
                title: "Privacidade & LGPD",
                headerTitleAlign: "center",
                headerStyle: headerStyles.header,
                headerTintColor: headerStyles.header.color,
                statusBarBackgroundColor: headerStyles.statusbar.backgroundColor,
                animation: "slide_from_bottom",
                animationDuration: 280,
                gestureEnabled: true,
                contentStyle: { backgroundColor: palette.canvas },
            }}
        />
    );
}
