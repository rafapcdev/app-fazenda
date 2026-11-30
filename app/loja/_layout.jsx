import { Stack } from "expo-router";
import { headerStyles, palette } from "../../styles/app";

export default function LojaLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: true,
                title: "Loja do Produtor",
                headerTitleAlign: "center",
                headerStyle: headerStyles.header,
                headerTintColor: headerStyles.header.color,
                statusBarBackgroundColor: headerStyles.statusbar.backgroundColor,
                animation: "slide_from_right",
                animationDuration: 260,
                contentStyle: { backgroundColor: palette.canvas },
            }}
        />
    );
}
