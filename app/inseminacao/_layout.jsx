import { Stack } from "expo-router";
import { headerStyles, palette } from "../../styles/app";

export default function InseminacaoLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: true,
                headerTitleAlign: "center",
                headerStyle: headerStyles.header,
                headerTintColor: headerStyles.header.color,
                statusBarBackgroundColor: headerStyles.statusbar.backgroundColor,
                animation: "slide_from_right",
                animationDuration: 260,
                gestureEnabled: true,
                contentStyle: { backgroundColor: palette.canvas },
            }}
        />
    );
}
