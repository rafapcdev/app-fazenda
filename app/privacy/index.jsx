import React, { useState } from "react";
import { View, Text, ScrollView, Share, Linking, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "../../contexts/AuthContext";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import {
    PRIVACY_POLICY_SECTIONS,
    PRIVACY_POLICY_VERSION,
    getDpoContact,
} from "../../src/privacy/lgpd";
import CustomButton from "../../components/CustomButton";
import Badge from "../../components/ui/Badge";
import { PageTransition } from "../../components/ui/PageTransition";
import {
    buildTextReportPdfData,
    exportDocumentToPdf,
} from "../../src/export/pdfExporter";

export default function PrivacyScreen() {
    const { user, exportMyPersonalData, deleteAccountAndAllData } = useAuth();
    const router = useRouter();
    const [busyAction, setBusyAction] = useState(null); // "export" | "delete" | null
    const dpo = getDpoContact();

    async function handleExportData() {
        setBusyAction("export");
        try {
            const jsonText = await exportMyPersonalData();
            await Share.share({
                title: "FarmCare — Exportação de Dados Pessoais (LGPD)",
                message: jsonText,
            });
        } catch (error) {
            AlertMessage(`Erro ao exportar seus dados: ${error.message}`, "Portabilidade LGPD");
        } finally {
            setBusyAction(null);
        }
    }

    async function handleExportDataPdf() {
        setBusyAction("pdf");
        try {
            const jsonText = await exportMyPersonalData();
            await exportDocumentToPdf(
                buildTextReportPdfData({
                    title: "Relatório de Portabilidade de Dados (LGPD)",
                    subtitle: `Titular: ${user?.email || ""} • Lei nº 13.709/2018 (Art. 18, V)`,
                    bodyText: jsonText,
                })
            );
        } catch (error) {
            AlertMessage(`Erro ao gerar PDF LGPD: ${error.message}`, "Portabilidade LGPD");
        } finally {
            setBusyAction(null);
        }
    }

    function handleContactDpo() {
        const subject = encodeURIComponent("Solicitação LGPD — FarmCare");
        const body = encodeURIComponent(
            `Olá ${dpo.name},\n\nSou titular da conta ${user?.email || ""} (UID: ${user?.uid || ""}) e gostaria de solicitar:`
        );
        Linking.openURL(`mailto:${dpo.email}?subject=${subject}&body=${body}`).catch(() => {
            AlertMessage(`Envie sua solicitação diretamente para: ${dpo.email}`, "Contato DPO");
        });
    }

    function handleRequestAccountDeletion() {
        ConfirmAction(
            "Excluir conta definitivamente (LGPD)",
            "Esta ação apagará PERMANENTEMENTE sua conta, todas as suas fazendas, animais, histórico reprodutivo, movimentações, custos e dados locais do aparelho. Não é possível desfazer. Deseja continuar?",
            async () => {
                setBusyAction("delete");
                try {
                    await deleteAccountAndAllData();
                    AlertMessage(
                        "Sua conta e todos os seus dados foram excluídos permanentemente.",
                        "Conta Excluída"
                    );
                    router.replace("/login");
                } catch (error) {
                    AlertMessage(error.message, "Exclusão de Conta");
                } finally {
                    setBusyAction(null);
                }
            }
        );
    }

    return (
        <ScrollView
            style={appStyles.container}
            contentContainerStyle={{
                paddingBottom: 48,
                maxWidth: 820,
                width: "100%",
                alignSelf: "center",
            }}
            showsVerticalScrollIndicator={false}
        >
            <PageTransition fill={false} duration={260} distance={14}>
            {/* Resumo do Titular */}
            <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                    <View style={styles.shieldBox}>
                        <Ionicons name="shield-checkmark" size={26} color={palette.inkInverse} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>Central de Privacidade (LGPD)</Text>
                        <Text style={styles.heroSub}>
                            Lei nº 13.709/2018 • Política v{PRIVACY_POLICY_VERSION}
                        </Text>
                    </View>
                </View>

                {user?.email ? (
                    <View style={styles.accountBadge}>
                        <Ionicons name="person-circle-outline" size={16} color={palette.inkInverse} />
                        <Text style={styles.accountText} numberOfLines={1}>
                            Titular: {user.email}
                        </Text>
                    </View>
                ) : null}
            </View>

            {/* Portabilidade de Dados (Art. 18, II e V) */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Badge label="Art. 18, V" variant="primary" />
                    <Text style={styles.cardTitle}>Portabilidade dos Seus Dados</Text>
                </View>
                <Text style={styles.cardText}>
                    Exporte uma cópia completa em JSON contendo seu perfil, consentimento, fazendas,
                    rebanho, movimentações, custos, mortes, nutrição e observações.
                </Text>
                <CustomButton
                    buttonText={
                        busyAction === "export"
                            ? "Gerando arquivo JSON..."
                            : "Exportar todos os meus dados (JSON)"
                    }
                    icon="download-outline"
                    disabled={Boolean(busyAction)}
                    onPress={handleExportData}
                />
                <CustomButton
                    buttonText={
                        busyAction === "pdf"
                            ? "Gerando documento PDF..."
                            : "Exportar Relatório dos Meus Dados (PDF)"
                    }
                    icon="document-text-outline"
                    disabled={Boolean(busyAction)}
                    customTouchableStyle={{ backgroundColor: palette.info, marginTop: 8 }}
                    onPress={handleExportDataPdf}
                />
            </View>

            {/* Canal do Encarregado — DPO (Art. 41) */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Badge label="Art. 41" variant="info" />
                    <Text style={styles.cardTitle}>Encarregado pelo Tratamento (DPO)</Text>
                </View>
                <Text style={styles.cardText}>
                    {dpo.name}
                    {"\n"}E-mail: {dpo.email}
                    {"\n"}Prazo legal de resposta: até {dpo.responseSlaDays} dias (Art. 19).
                </Text>
                <CustomButton
                    buttonText="Falar com o Encarregado (DPO)"
                    icon="mail-outline"
                    onPress={handleContactDpo}
                    customTouchableStyle={{ backgroundColor: palette.info }}
                />
            </View>

            {/* Política de Privacidade Completa */}
            <View style={styles.card}>
                <Text style={[styles.cardTitle, { marginBottom: spacing.md }]}>
                    Política de Privacidade & Termos (v{PRIVACY_POLICY_VERSION})
                </Text>
                {PRIVACY_POLICY_SECTIONS.map((sec) => (
                    <View key={sec.id} style={styles.policyBlock}>
                        <Text style={styles.policyHeading}>{sec.title}</Text>
                        <Text style={styles.policyBody}>{sec.body}</Text>
                    </View>
                ))}
            </View>

            {/* Direito ao Esquecimento / Exclusão Definitiva (Art. 18, VI) */}
            <View style={[styles.card, styles.dangerCard]}>
                <View style={styles.cardHeader}>
                    <Badge label="Art. 18, VI" variant="danger" />
                    <Text style={[styles.cardTitle, { color: palette.danger }]}>
                        Direito à Eliminação de Dados
                    </Text>
                </View>
                <Text style={styles.cardText}>
                    Você pode encerrar sua conta e apagar definitivamente todos os seus dados dos
                    servidores Firebase e do armazenamento local deste aparelho.
                </Text>
                <CustomButton
                    buttonText={
                        busyAction === "delete"
                            ? "Excluindo conta e dados..."
                            : "Excluir minha conta e todos os dados"
                    }
                    icon="trash-outline"
                    disabled={Boolean(busyAction)}
                    onPress={handleRequestAccountDeletion}
                    customTouchableStyle={{ backgroundColor: palette.danger }}
                />
            </View>
            </PageTransition>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    heroCard: {
        backgroundColor: palette.primary,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadows.card,
    },
    heroTop: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    shieldBox: {
        width: 46,
        height: 46,
        borderRadius: radius.md,
        backgroundColor: "rgba(255,255,255,0.18)",
        alignItems: "center",
        justifyContent: "center",
    },
    heroTitle: {
        fontSize: 18,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    heroSub: {
        fontSize: 12,
        color: "rgba(255,255,255,0.85)",
        marginTop: 2,
    },
    accountBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: spacing.md,
        backgroundColor: "rgba(255,255,255,0.14)",
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.sm,
    },
    accountText: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkInverse,
        flex: 1,
    },
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    dangerCard: {
        borderColor: "#F5C2C2",
        backgroundColor: "#FFFDFD",
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 8,
        flexWrap: "wrap",
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    cardText: {
        fontSize: 13,
        color: palette.inkSecondary,
        lineHeight: 19,
        marginBottom: spacing.sm,
    },
    policyBlock: {
        marginBottom: spacing.md,
        paddingBottom: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
    },
    policyHeading: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 4,
    },
    policyBody: {
        fontSize: 13,
        color: palette.inkSecondary,
        lineHeight: 19,
    },
});
