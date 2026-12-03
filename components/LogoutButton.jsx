import { View, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CustomButton from "@/components/CustomButton";
import { useAuth } from "../contexts/AuthContext";
import { useRouter } from "expo-router";
import { headerStyles } from "@/styles/app";
import { ConfirmAction, AlertMessage } from "@/functions/Alert";

export default function LogoutButton() {
    const { signOut } = useAuth();
    const router = useRouter();

    const handleLogout = () => {
        ConfirmAction("Sair da conta", "Deseja realmente encerrar sua sessão?", async () => {
            try {
                await signOut();
                router.replace("/login");
            } catch (error) {
                console.error(error);
                AlertMessage(error.message || "Não foi possível sair da conta.");
            }
        });
    };

    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity
                onPress={() => router.push("/privacy")}
                accessibilityLabel="Privacidade e LGPD"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                    width: 34,
                    height: 34,
                    borderRadius: 999,
                    backgroundColor: "rgba(255, 255, 255, 0.16)",
                    borderWidth: 1,
                    borderColor: "rgba(255, 255, 255, 0.28)",
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            <CustomButton
                buttonText={"Sair"}
                customTouchableStyle={headerStyles.logout.customTouchableStyle}
                customButtonStyle={headerStyles.logout.customButtonStyle}
                onPress={handleLogout}
            />
        </View>
    );
}
