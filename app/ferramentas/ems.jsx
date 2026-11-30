import React, { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import EmsCalculatorPanel from "../../components/tools/EmsCalculatorPanel";
import { PageTransition } from "../../components/ui/PageTransition";
import { appStyles } from "../../styles/app";

export default function EmsStandaloneScreen() {
    const { federacao, raca } = useLocalSearchParams();
    const navigation = useNavigation();

    useEffect(() => {
        navigation.setOptions({
            title: "Calculadora EMS (Gatos)",
        });
    }, [navigation]);

    return (
        <View style={appStyles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingBottom: 56,
                    maxWidth: 880,
                    width: "100%",
                    alignSelf: "center",
                }}
            >
                <PageTransition fill={false} duration={260} distance={12}>
                    <EmsCalculatorPanel
                        initialFederation={typeof federacao === "string" ? federacao : "fife"}
                        initialBreed={typeof raca === "string" ? raca : "BSH"}
                        showEducationalContent
                    />
                </PageTransition>
            </ScrollView>
        </View>
    );
}
