import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Linking,
} from "react-native";
import { useState, useRef, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import CustomModal from "../../components/CustomModal";
import RenderInput from "../../components/RenderInput";
import CustomButton from "../../components/CustomButton";
import { PageTransition } from "../../components/ui/PageTransition";
import { useAuth } from "../../contexts/AuthContext";
import { accountRef, createAccount } from "@/src/offline/runtimeSync";
import { useRouter } from "expo-router";
import { AlertMessage } from "../../functions/Alert";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { isEmailValid, isPasswordValid } from "../../functions/app";
import { updateProfile } from "firebase/auth";
import {
    buildConsentMetadata,
    PRIVACY_POLICY_SECTIONS,
    PRIVACY_POLICY_VERSION,
} from "../../src/privacy/lgpd";

export default function LoginScreen() {
    const [modalVisible, setModalVisible] = useState(false);
    const [modalVisibleResetPassword, setModalVisibleResetPassword] = useState(false);
    const [privacyModalVisible, setPrivacyModalVisible] = useState(false);
    const [consentAccepted, setConsentAccepted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [oauthLoading, setOauthLoading] = useState(null); // "google" | "facebook" | null
    const [authError, setAuthError] = useState(null); // { message, isProviderDisabled }

    const [loginEmail, setLoginEmail] = useState("");
    const [loginPassword, setLoginPassword] = useState("");

    const [signUpNome, setSignUpNome] = useState("");
    const [signUpEmail, setSignUpEmail] = useState("");
    const [signUpPassword, setSignUpPassword] = useState("");

    const [resetEmail, setResetEmail] = useState("");

    const { user, signIn, signUp, signInWithGoogle, signInWithFacebook, loading, resetPassword } =
        useAuth();
    const router = useRouter();
    const passwordRef = useRef(null);
    const emailCadastroRef = useRef(null);
    const senhaCadastroRef = useRef(null);

    const firebaseProvidersUrl = `https://console.firebase.google.com/project/${
        process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "tcc1-6eed7"
    }/authentication/providers`;

    useEffect(() => {
        if (!loading && user) {
            router.replace("/");
        }
    }, [user, loading, router]);

    function isFormInvalid(...args) {
        if (
            !args.every((arg) =>
                typeof arg === "string" ? arg.trim().length > 0 : Boolean(arg)
            )
        ) {
            AlertMessage("Preencha todos os campos");
            return true;
        }
        return false;
    }

    function clearSignUpForm() {
        setSignUpNome("");
        setSignUpEmail("");
        setSignUpPassword("");
        setConsentAccepted(false);
    }

    async function onSignIn() {
        setAuthError(null);
        if (isFormInvalid(loginEmail, loginPassword)) return;
        if (!isEmailValid(loginEmail) || !isPasswordValid(loginPassword)) return;

        setSubmitting(true);
        try {
            await signIn(loginEmail.trim(), loginPassword);
            router.replace("/");
        } catch (error) {
            setAuthError({ message: error.message, isProviderDisabled: false });
        } finally {
            setSubmitting(false);
        }
    }

    async function onGoogleLogin() {
        setAuthError(null);
        setOauthLoading("google");
        try {
            const signedUser = await signInWithGoogle();
            if (signedUser) {
                router.replace("/");
            }
        } catch (error) {
            const msg = error?.message || "Erro ao conectar com Google.";
            setAuthError({
                message: msg,
                isProviderDisabled: msg.toLowerCase().includes("desabilitado"),
            });
        } finally {
            setOauthLoading(null);
        }
    }

    async function onFacebookLogin() {
        setAuthError(null);
        setOauthLoading("facebook");
        try {
            const signedUser = await signInWithFacebook();
            if (signedUser) {
                router.replace("/");
            }
        } catch (error) {
            const msg = error?.message || "Erro ao conectar com Facebook.";
            setAuthError({
                message: msg,
                isProviderDisabled: msg.toLowerCase().includes("desabilitado"),
            });
        } finally {
            setOauthLoading(null);
        }
    }

    async function onSignUp() {
        if (isFormInvalid(signUpNome, signUpEmail, signUpPassword)) return;
        if (!isEmailValid(signUpEmail) || !isPasswordValid(signUpPassword)) return;
        if (!consentAccepted) {
            AlertMessage(
                "Para criar sua conta, é necessário aceitar a Política de Privacidade e os Termos de Uso (LGPD).",
                "Consentimento LGPD"
            );
            return;
        }

        setSubmitting(true);
        try {
            const cleanEmail = signUpEmail.trim();
            const cleanName = signUpNome.trim();
            const newUser = await signUp(cleanEmail, signUpPassword);
            const userDoc = accountRef(newUser.uid);
            const consent = buildConsentMetadata();

            await createAccount(userDoc, {
                nome: cleanName,
                email: cleanEmail,
                fazendas: [],
                animais: [],
                criadoEm: new Date(),
                atualizadoEm: new Date(),
                ...consent,
            });

            await updateProfile(newUser, { displayName: cleanName });
            setModalVisible(false);
            clearSignUpForm();
            router.replace("/");
        } catch (error) {
            AlertMessage(`Erro ao criar conta\n${error.message}`);
        } finally {
            setSubmitting(false);
        }
    }

    async function onHandleResetPassword() {
        if (!isEmailValid(resetEmail)) return;

        setSubmitting(true);
        try {
            await resetPassword(resetEmail.trim());
            AlertMessage(
                "E-mail de redefinição enviado! Verifique sua caixa de entrada e o lixo eletrônico."
            );
            setModalVisibleResetPassword(false);
            setResetEmail("");
        } catch (error) {
            console.error("Erro ao enviar e-mail:", error.message);
            AlertMessage(`Falha ao enviar e-mail: ${error.message}`);
        } finally {
            setSubmitting(false);
        }
    }

    if (loading) {
        return (
            <View style={appStyles.centeredContainer}>
                <ActivityIndicator size="large" color={palette.primary} />
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: palette.canvas }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
            >
                <PageTransition fill={false} style={styles.authContainer} duration={320} distance={18}>
                    <View style={styles.brandHeader}>
                        <View style={styles.logoBadge}>
                            <Ionicons name="paw" size={34} color={palette.inkInverse} />
                        </View>
                        <Text style={styles.brandName}>FarmCare</Text>
                        <Text style={styles.brandSubtitle}>
                            Gestão inteligente para criadores de cães, aves, bovinos, búfalos, equinos e mais
                        </Text>
                    </View>

                    <View style={styles.formCard}>
                        <Text style={styles.cardHeading}>Entrar na sua conta</Text>

                        {authError ? (
                            <View style={styles.errorBanner}>
                                <View style={styles.errorBannerTop}>
                                    <Ionicons
                                        name="alert-circle"
                                        size={18}
                                        color={palette.danger}
                                    />
                                    <Text style={styles.errorBannerText}>
                                        {authError.message}
                                    </Text>
                                    <TouchableOpacity
                                        onPress={() => setAuthError(null)}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                        <Ionicons
                                            name="close"
                                            size={16}
                                            color={palette.danger}
                                        />
                                    </TouchableOpacity>
                                </View>
                                {authError.isProviderDisabled ? (
                                    <TouchableOpacity
                                        style={styles.consoleLinkBtn}
                                        onPress={() => Linking.openURL(firebaseProvidersUrl)}
                                    >
                                        <Ionicons
                                            name="open-outline"
                                            size={14}
                                            color={palette.inkInverse}
                                        />
                                        <Text style={styles.consoleLinkText}>
                                            Ativar Google/Facebook no Firebase Console
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ) : null}

                    <Text style={appStyles.fieldLabel}>E-mail</Text>
                    <RenderInput
                        icon={"mail-outline"}
                        placeholder={"seu@email.com.br"}
                        value={loginEmail}
                        setValue={setLoginEmail}
                        isPassword={false}
                        keyboardType={"email-address"}
                        onSubmitEditing={() => passwordRef.current?.focus()}
                    />

                    <Text style={appStyles.fieldLabel}>Senha</Text>
                    <RenderInput
                        icon={"lock-closed-outline"}
                        placeholder={"Digite sua senha"}
                        value={loginPassword}
                        setValue={setLoginPassword}
                        isPassword={true}
                        onSubmitEditing={onSignIn}
                        ref={passwordRef}
                    />

                    <TouchableOpacity
                        onPress={() => {
                            setResetEmail(loginEmail);
                            setModalVisibleResetPassword(true);
                        }}
                        style={styles.forgotLink}
                    >
                        <Text style={styles.forgotText}>Esqueceu a senha?</Text>
                    </TouchableOpacity>

                    <CustomButton
                        buttonText={submitting ? "Entrando..." : "Entrar"}
                        icon="log-in-outline"
                        disabled={submitting || Boolean(oauthLoading)}
                        customTouchableStyle={{ marginTop: 8 }}
                        onPress={onSignIn}
                    />

                    <View style={styles.dividerRow}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerText}>ou continue com</Text>
                        <View style={styles.dividerLine} />
                    </View>

                    <View style={styles.socialGroup}>
                        <CustomButton
                            buttonText={
                                oauthLoading === "google"
                                    ? "Conectando Google..."
                                    : "Continuar com Google"
                            }
                            icon="logo-google"
                            iconColor="#DB4437"
                            disabled={submitting || Boolean(oauthLoading)}
                            onPress={onGoogleLogin}
                            customTouchableStyle={styles.googleButton}
                            customButtonStyle={styles.googleButtonText}
                        />

                        <CustomButton
                            buttonText={
                                oauthLoading === "facebook"
                                    ? "Conectando Facebook..."
                                    : "Continuar com Facebook"
                            }
                            icon="logo-facebook"
                            iconColor="#FFFFFF"
                            disabled={submitting || Boolean(oauthLoading)}
                            onPress={onFacebookLogin}
                            customTouchableStyle={styles.facebookButton}
                            customButtonStyle={styles.facebookButtonText}
                        />
                    </View>
                </View>

                <TouchableOpacity
                    onPress={() => setModalVisible(true)}
                    style={styles.footerLink}
                    activeOpacity={0.75}
                >
                    <Text style={styles.linkText}>Ainda não tem uma conta?</Text>
                    <Text style={styles.linkBold}> Cadastre-se grátis</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => router.push("/mercado")}
                    style={styles.privacyLink}
                    activeOpacity={0.75}
                >
                    <Ionicons name="storefront-outline" size={15} color={palette.primary} />
                    <Text style={styles.privacyLinkText}>
                        Explorar Mercado FarmCare (Animais, Derivados & Mumbuca)
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => router.push("/assistente")}
                    style={styles.privacyLink}
                    activeOpacity={0.75}
                >
                    <Ionicons name="chatbubbles-outline" size={15} color={palette.primary} />
                    <Text style={styles.privacyLinkText}>
                        Assistente IA & Vet (Ajuda para configurar o app)
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => router.push("/ferramentas")}
                    style={styles.privacyLink}
                    activeOpacity={0.75}
                >
                    <Ionicons name="sparkles-outline" size={15} color={palette.primary} />
                    <Text style={styles.privacyLinkText}>
                        Ferramentas gratuitas: Calculadora EMS, COI e Ninhadas
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => setPrivacyModalVisible(true)}
                    style={styles.privacyLink}
                    activeOpacity={0.75}
                >
                    <Ionicons name="shield-checkmark-outline" size={15} color={palette.primary} />
                    <Text style={styles.privacyLinkText}>
                        Política de Privacidade e LGPD (v{PRIVACY_POLICY_VERSION})
                    </Text>
                </TouchableOpacity>
                </PageTransition>

                <CustomModal
                    modalVisible={modalVisible}
                    setModalVisible={setModalVisible}
                    modalTitle={"Criar conta"}
                    onRequestClose={clearSignUpForm}
                >
                    <Text style={appStyles.fieldLabel}>Nome completo</Text>
                    <RenderInput
                        icon={"person-outline"}
                        placeholder={"Seu nome"}
                        value={signUpNome}
                        setValue={setSignUpNome}
                        isPassword={false}
                        onSubmitEditing={() => emailCadastroRef.current?.focus()}
                    />

                    <Text style={appStyles.fieldLabel}>E-mail</Text>
                    <RenderInput
                        icon={"mail-outline"}
                        placeholder={"seu@email.com.br"}
                        value={signUpEmail}
                        setValue={setSignUpEmail}
                        isPassword={false}
                        keyboardType={"email-address"}
                        ref={emailCadastroRef}
                        onSubmitEditing={() => senhaCadastroRef.current?.focus()}
                    />

                    <Text style={appStyles.fieldLabel}>Senha (mín. 6 caracteres)</Text>
                    <RenderInput
                        icon={"lock-closed-outline"}
                        placeholder={"Crie uma senha segura"}
                        value={signUpPassword}
                        setValue={setSignUpPassword}
                        isPassword={true}
                        ref={senhaCadastroRef}
                        onSubmitEditing={onSignUp}
                    />

                    <TouchableOpacity
                        style={styles.consentRow}
                        onPress={() => setConsentAccepted((prev) => !prev)}
                        activeOpacity={0.8}
                    >
                        <Ionicons
                            name={consentAccepted ? "checkbox" : "square-outline"}
                            size={22}
                            color={consentAccepted ? palette.primary : palette.inkMuted}
                        />
                        <Text style={styles.consentText}>
                            Li e concordo com a{" "}
                            <Text
                                style={styles.consentLink}
                                onPress={() => setPrivacyModalVisible(true)}
                            >
                                Política de Privacidade e LGPD
                            </Text>{" "}
                            (v{PRIVACY_POLICY_VERSION}).
                        </Text>
                    </TouchableOpacity>

                    <View style={appStyles.modalActionsButtons}>
                        <CustomButton
                            buttonText={"Cancelar"}
                            onPress={() => {
                                setModalVisible(false);
                                clearSignUpForm();
                            }}
                            customTouchableStyle={appStyles.customTouchableStyleCancel}
                            customButtonStyle={appStyles.customButtonStyleCancel}
                        />
                        <CustomButton
                            buttonText={submitting ? "Criando..." : "Cadastrar"}
                            disabled={submitting}
                            onPress={onSignUp}
                            customTouchableStyle={appStyles.customTouchableStyleSubmit}
                            customButtonStyle={appStyles.customButtonStyleSubmit}
                        />
                    </View>
                </CustomModal>

                <CustomModal
                    modalVisible={modalVisibleResetPassword}
                    setModalVisible={setModalVisibleResetPassword}
                    modalTitle={"Recuperar acesso"}
                    onRequestClose={() => setResetEmail("")}
                >
                    <Text style={styles.modalHint}>
                        Informe o e-mail da sua conta para receber o link de redefinição de senha.
                    </Text>

                    <RenderInput
                        icon={"mail-outline"}
                        placeholder={"seu@email.com.br"}
                        value={resetEmail}
                        setValue={setResetEmail}
                        isPassword={false}
                        keyboardType={"email-address"}
                        onSubmitEditing={onHandleResetPassword}
                    />

                    <View style={appStyles.modalActionsButtons}>
                        <CustomButton
                            buttonText={"Cancelar"}
                            onPress={() => {
                                setModalVisibleResetPassword(false);
                                setResetEmail("");
                            }}
                            customTouchableStyle={appStyles.customTouchableStyleCancel}
                            customButtonStyle={appStyles.customButtonStyleCancel}
                        />
                        <CustomButton
                            buttonText={submitting ? "Enviando..." : "Enviar link"}
                            disabled={submitting}
                            onPress={onHandleResetPassword}
                            customTouchableStyle={appStyles.customTouchableStyleSubmit}
                            customButtonStyle={appStyles.customButtonStyleSubmit}
                        />
                    </View>
                </CustomModal>

                <CustomModal
                    modalVisible={privacyModalVisible}
                    setModalVisible={setPrivacyModalVisible}
                    modalTitle={`Privacidade & LGPD (v${PRIVACY_POLICY_VERSION})`}
                >
                    {PRIVACY_POLICY_SECTIONS.map((sec) => (
                        <View key={sec.id} style={styles.policySection}>
                            <Text style={styles.policyTitle}>{sec.title}</Text>
                            <Text style={styles.policyBody}>{sec.body}</Text>
                        </View>
                    ))}
                    <CustomButton
                        buttonText="Entendi"
                        onPress={() => setPrivacyModalVisible(false)}
                    />
                </CustomModal>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.xl,
    },
    authContainer: {
        width: "100%",
        maxWidth: 440,
        alignSelf: "center",
    },
    brandHeader: {
        alignItems: "center",
        marginBottom: spacing.xl,
    },
    logoBadge: {
        width: 68,
        height: 68,
        borderRadius: radius.xl,
        backgroundColor: palette.primary,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: spacing.md,
        ...shadows.floating,
    },
    brandName: {
        fontSize: 28,
        fontWeight: "800",
        color: palette.ink,
        letterSpacing: -0.5,
    },
    brandSubtitle: {
        fontSize: 14,
        color: palette.inkSecondary,
        textAlign: "center",
        marginTop: 4,
        maxWidth: 280,
    },
    formCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.xl,
        padding: spacing.xl,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeading: {
        fontSize: 18,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.lg,
    },
    forgotLink: {
        alignSelf: "flex-end",
        marginTop: -4,
        marginBottom: spacing.md,
    },
    forgotText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.primaryLight,
    },
    footerLink: {
        flexDirection: "row",
        justifyContent: "center",
        marginTop: spacing.xl,
        paddingVertical: 8,
    },
    linkText: {
        color: palette.inkSecondary,
        fontSize: 14,
    },
    linkBold: {
        color: palette.primary,
        fontSize: 14,
        fontWeight: "800",
    },
    modalHint: {
        fontSize: 14,
        color: palette.inkSecondary,
        marginBottom: spacing.md,
        lineHeight: 20,
    },
    dividerRow: {
        flexDirection: "row",
        alignItems: "center",
        marginVertical: spacing.lg,
        gap: 10,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: palette.border,
    },
    dividerText: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    socialGroup: {
        gap: 8,
    },
    googleButton: {
        backgroundColor: palette.surface,
        borderWidth: 1.5,
        borderColor: palette.borderStrong,
        marginTop: 0,
    },
    googleButtonText: {
        color: palette.ink,
        fontSize: 14,
        fontWeight: "700",
    },
    facebookButton: {
        backgroundColor: "#1877F2",
        marginTop: 0,
    },
    facebookButtonText: {
        color: "#FFFFFF",
        fontSize: 14,
        fontWeight: "700",
    },
    privacyLink: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        marginTop: 8,
        paddingVertical: 6,
    },
    privacyLinkText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.primary,
    },
    consentRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        marginTop: 4,
        marginBottom: 8,
        padding: 10,
        borderRadius: radius.md,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
    },
    consentText: {
        flex: 1,
        fontSize: 13,
        color: palette.inkSecondary,
        lineHeight: 18,
    },
    consentLink: {
        color: palette.primary,
        fontWeight: "800",
        textDecorationLine: "underline",
    },
    policySection: {
        marginBottom: 14,
    },
    policyTitle: {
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
    errorBanner: {
        backgroundColor: palette.dangerSoft,
        borderWidth: 1,
        borderColor: "#F5C2C2",
        borderRadius: radius.md,
        padding: 12,
        marginBottom: spacing.md,
        gap: 8,
    },
    errorBannerTop: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
    },
    errorBannerText: {
        flex: 1,
        fontSize: 12.5,
        fontWeight: "600",
        color: palette.danger,
        lineHeight: 18,
    },
    consoleLinkBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: palette.danger,
        borderRadius: radius.sm,
        paddingVertical: 8,
        paddingHorizontal: 10,
    },
    consoleLinkText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkInverse,
    },
});
