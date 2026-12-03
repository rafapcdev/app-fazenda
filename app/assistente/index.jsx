import React, { useEffect, useRef, useState } from "react";
import {
    View,
    Text,
    Image,
    ScrollView,
    TextInput,
    TouchableOpacity,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Linking,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { accountRef, readAccount } from "@/src/offline/runtimeSync";
import { useAuth } from "@/contexts/AuthContext";
import AnimatedPressable from "../../components/ui/AnimatedPressable";
import Badge from "../../components/ui/Badge";
import CustomModal from "../../components/CustomModal";
import CustomButton from "../../components/CustomButton";
import { PageTransition } from "../../components/ui/PageTransition";
import { askFarmCareAssistant } from "../../src/ai/ragEngine";
import { pickAnimalMedia } from "../../src/field/mediaCapture";
import { AlertMessage } from "../../functions/Alert";
import {
    DEFAULT_GEMINI_MODEL,
    GEMINI_MODELS,
    clearGeminiAppKey,
    getGeminiConfig,
    hydrateGeminiConfig,
    saveGeminiConfig,
    testGeminiConnection,
} from "../../src/ai/geminiConfig";
import { palette, radius, shadows, spacing } from "../../styles/app";

const AI_STUDIO_URL = "https://aistudio.google.com/apikey";

const QUICK_PROMPTS = {
    criador: [
        "Quais minhas prioridades hoje na criação?",
        "Como ativar a Loja Online com QR Code?",
        "Como cadastrar criadouro usando ViaCEP?",
        "Como montar um plano vacinal básico para o meu plantel?",
        "Como melhorar minha margem de lucro?",
    ],
    veterinario: [
        "Protocolo FAMACHA graus 1 a 5 (ovinos/caprinos)",
        "Conduta de estresse térmico (ITU) em aves e coelhos",
        "Sinais de alerta e distocia no parto",
        "ECC ideal ao parto e avaliação ABCZ EPMURAS",
        "Diagnóstico diferencial para diarreia neonatal em bezerros",
    ],
};

function renderFormattedText(rawText, isUser) {
    const parts = String(rawText || "").split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
    return parts.map((part, idx) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
            return (
                <Text
                    key={idx}
                    style={[
                        styles.bubbleText,
                        isUser && styles.bubbleTextUser,
                        { fontWeight: "800" },
                    ]}
                >
                    {part.slice(2, -2)}
                </Text>
            );
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
            return (
                <Text
                    key={idx}
                    style={[
                        styles.bubbleText,
                        isUser && styles.bubbleTextUser,
                        {
                            fontStyle: "italic",
                            color: isUser ? palette.inkInverse : palette.inkSecondary,
                        },
                    ]}
                >
                    {part.slice(1, -1)}
                </Text>
            );
        }
        return (
            <Text key={idx} style={[styles.bubbleText, isUser && styles.bubbleTextUser]}>
                {part}
            </Text>
        );
    });
}

export default function AssistenteScreen() {
    const { user, dataVersion } = useAuth();
    const router = useRouter();
    const scrollRef = useRef(null);

    const [role, setRole] = useState("criador"); // "criador" | "veterinario"
    const [geminiCfg, setGeminiCfg] = useState(() => getGeminiConfig());
    const [useCloudAi, setUseCloudAi] = useState(true);
    const [inputText, setInputText] = useState("");
    const [thinking, setThinking] = useState(false);
    const [pendingMedia, setPendingMedia] = useState(null);
    const [pickingMedia, setPickingMedia] = useState(false);

    // Modal de Configuração do Modo Híbrido (Gemini Flash)
    const [configModalOpen, setConfigModalOpen] = useState(false);
    const [draftApiKey, setDraftApiKey] = useState("");
    const [draftModel, setDraftModel] = useState(DEFAULT_GEMINI_MODEL);
    const [showKeyText, setShowKeyText] = useState(false);
    const [testingGemini, setTestingGemini] = useState(false);
    const [testFeedback, setTestFeedback] = useState(null);
    const [bannerDismissed, setBannerDismissed] = useState(false);

    const [farms, setFarms] = useState([]);
    const [animals, setAnimals] = useState([]);
    const [messages, setMessages] = useState([
        {
            id: "welcome",
            sender: "bot",
            engine: "rag-local",
            text:
                "Olá! Sou o **Assistente IA do FarmCare** com **Modo Híbrido (RAG Local + Gemini 3.8 Flash)**.\n\n" +
                "Posso ajudar você a **configurar e usar cada recurso do app**, analisar **saúde e manejo de qualquer espécie** e apoiar **criadores e veterinários** com o contexto do seu plantel.",
            sources: [],
            actions: [
                { label: "Abrir Ferramentas EMS & Normas", route: "/ferramentas" },
            ],
        },
    ]);

    useEffect(() => {
        let mounted = true;
        hydrateGeminiConfig().then((cfg) => {
            if (!mounted) return;
            setGeminiCfg(cfg);
            setUseCloudAi(cfg.enabled);
            setDraftModel(cfg.model || DEFAULT_GEMINI_MODEL);
        });
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        async function loadContext() {
            if (!user?.uid) return;
            try {
                const snap = await readAccount(accountRef(user.uid));
                if (snap.exists() && mounted) {
                    const data = snap.data() || {};
                    setFarms(data.fazendas || []);
                    setAnimals(data.animais || []);
                }
            } catch {
                // Offline-safe
            }
        }
        loadContext();
        return () => {
            mounted = false;
        };
    }, [user?.uid, dataVersion]);

    const isHybridReady = Boolean(geminiCfg.apiKey && useCloudAi);

    function openConfigModal() {
        const current = getGeminiConfig();
        setDraftApiKey(current.source === "app" ? current.apiKey : "");
        setDraftModel(current.model || DEFAULT_GEMINI_MODEL);
        setTestFeedback(null);
        setShowKeyText(false);
        setConfigModalOpen(true);
    }

    async function handleToggleCloudMode() {
        const next = !useCloudAi;
        setUseCloudAi(next);
        const updated = await saveGeminiConfig({ enabled: next });
        setGeminiCfg(updated);
    }

    async function handleTestConnection() {
        setTestingGemini(true);
        setTestFeedback(null);
        try {
            const keyToTest = draftApiKey.trim() || geminiCfg.apiKey;
            const res = await testGeminiConnection(keyToTest, draftModel);
            setTestFeedback(res);
            if (res.ok && res.model && res.model !== draftModel) {
                setDraftModel(res.model);
            }
        } finally {
            setTestingGemini(false);
        }
    }

    async function handleSaveGeminiConfig() {
        const payload = {
            model: draftModel,
            enabled: true,
        };
        if (draftApiKey.trim()) {
            payload.apiKey = draftApiKey.trim();
        }
        const updated = await saveGeminiConfig(payload);
        setGeminiCfg(updated);
        setUseCloudAi(true);
        setConfigModalOpen(false);
    }

    async function handleRemoveAppKey() {
        const updated = await clearGeminiAppKey();
        setGeminiCfg(updated);
        setDraftApiKey("");
        setTestFeedback({
            ok: true,
            message:
                updated.source === "env"
                    ? "Chave local removida. Usando chave definida no arquivo .env."
                    : "Chave local removida. Assistente voltou para o modo RAG Local (Offline).",
        });
    }

    async function handlePickChatMedia(mode) {
        if (pickingMedia || thinking) return;
        setPickingMedia(true);
        try {
            const media = await pickAnimalMedia({
                preferCamera: mode === "camera",
                allowVideo: mode === "video",
                videoOnly: mode === "video",
            });
            if (media) {
                setPendingMedia(media);
            }
        } catch (err) {
            AlertMessage(err?.message || "Não foi possível carregar a mídia selecionada.");
        } finally {
            setPickingMedia(false);
        }
    }

    async function handleSend(customPrompt) {
        const rawText = String(customPrompt ?? inputText).trim();
        const attached = customPrompt === undefined ? pendingMedia : null;
        if ((!rawText && !attached) || thinking) return;

        const displayText =
            rawText ||
            (attached?.mediaType === "video"
                ? "Analise este vídeo do meu animal / criação."
                : "Analise esta imagem do meu animal / criação.");

        const historySnapshot = messages
            .filter((m) => m.id !== "welcome")
            .slice(-6)
            .map((m) => ({ sender: m.sender, text: m.text }));

        const userMsg = {
            id: `u_${Date.now()}`,
            sender: "user",
            text: displayText,
            attachment: attached
                ? {
                      uri: attached.uri,
                      mediaType: attached.mediaType,
                      fileName: attached.fileName,
                      durationSec: attached.durationSec,
                  }
                : null,
        };
        setMessages((prev) => [...prev, userMsg]);
        setInputText("");
        if (attached) setPendingMedia(null);
        setThinking(true);

        try {
            const reply = await askFarmCareAssistant({
                query: displayText,
                role,
                farms,
                animals,
                useCloudAi,
                history: historySnapshot,
                attachment: attached || undefined,
            });

            const botMsg = {
                id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                sender: "bot",
                engine: reply.engine,
                modelUsed: reply.modelUsed,
                cloudFallbackReason: reply.cloudFallbackReason,
                text: reply.answer,
                sources: reply.sources,
                actions: reply.suggestedActions,
            };
            setMessages((prev) => [...prev, botMsg]);
        } finally {
            setThinking(false);
            setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 120);
        }
    }

    const suggestions = QUICK_PROMPTS[role] || QUICK_PROMPTS.criador;

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: palette.canvas }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <PageTransition style={styles.responsiveWrap} duration={240} distance={10}>
                {/* CONTROLE DE PERFIL & MODO HÍBRIDO GEMINI */}
                <View style={styles.topControls}>
                    <View style={styles.roleSwitch}>
                        <AnimatedPressable
                            style={[
                                styles.roleBtn,
                                role === "criador" && styles.roleBtnActive,
                            ]}
                            onPress={() => setRole("criador")}
                            scaleTo={0.96}
                            haptic
                        >
                            <Ionicons
                                name="leaf-outline"
                                size={15}
                                color={role === "criador" ? palette.inkInverse : palette.primary}
                            />
                            <Text
                                style={[
                                    styles.roleBtnText,
                                    role === "criador" && { color: palette.inkInverse },
                                ]}
                            >
                                Modo Criador
                            </Text>
                        </AnimatedPressable>

                        <AnimatedPressable
                            style={[
                                styles.roleBtn,
                                role === "veterinario" && styles.roleBtnVetActive,
                            ]}
                            onPress={() => setRole("veterinario")}
                            scaleTo={0.96}
                            haptic
                        >
                            <Ionicons
                                name="medkit-outline"
                                size={15}
                                color={
                                    role === "veterinario" ? palette.inkInverse : palette.info
                                }
                            />
                            <Text
                                style={[
                                    styles.roleBtnText,
                                    role === "veterinario" && { color: palette.inkInverse },
                                ]}
                            >
                                Modo Veterinário
                            </Text>
                        </AnimatedPressable>
                    </View>

                    <View style={styles.engineRow}>
                        <TouchableOpacity
                            style={[
                                styles.enginePill,
                                isHybridReady && styles.enginePillActive,
                                !useCloudAi && styles.enginePillOffline,
                            ]}
                            onPress={handleToggleCloudMode}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name={
                                    isHybridReady
                                        ? "sparkles"
                                        : useCloudAi
                                          ? "key-outline"
                                          : "cloud-offline-outline"
                                }
                                size={13}
                                color={
                                    isHybridReady
                                        ? palette.info
                                        : useCloudAi
                                          ? palette.warning
                                          : palette.primaryDark
                                }
                            />
                            <Text
                                style={[
                                    styles.enginePillText,
                                    isHybridReady && { color: palette.info },
                                    !isHybridReady && useCloudAi && { color: palette.warning },
                                ]}
                            >
                                {isHybridReady
                                    ? `Híbrido Ativo • ${geminiCfg.model}`
                                    : useCloudAi
                                      ? "Híbrido pronto • Aguardando chave Gemini"
                                      : "Apenas RAG Local (Offline)"}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.configPillBtn}
                            onPress={openConfigModal}
                            activeOpacity={0.8}
                        >
                            <Ionicons name="settings-outline" size={13} color={palette.ink} />
                            <Text style={styles.configPillText}>
                                {geminiCfg.apiKey ? "Gerenciar Gemini" : "Configurar Gemini"}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* BANNER DE ATIVAÇÃO DO MODO HÍBRIDO QUANDO AINDA SEM CHAVE */}
                    {useCloudAi && !geminiCfg.apiKey && !bannerDismissed ? (
                        <View style={styles.hybridBanner}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.hybridBannerTitle}>
                                    Ative o Modo Híbrido com Gemini 3.8 Flash (Grátis)
                                </Text>
                                <Text style={styles.hybridBannerDesc}>
                                    Responde qualquer dúvida veterinária, de manejo e analisa fotos/vídeos dos animais além da base local. Tier gratuito do Google AI Studio (R$ 0,00).
                                </Text>
                            </View>
                            <View style={styles.hybridBannerActions}>
                                <TouchableOpacity
                                    style={styles.hybridBannerBtn}
                                    onPress={openConfigModal}
                                >
                                    <Ionicons name="sparkles" size={13} color={palette.inkInverse} />
                                    <Text style={styles.hybridBannerBtnText}>Ativar agora</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => setBannerDismissed(true)}
                                    style={{ padding: 4 }}
                                >
                                    <Ionicons name="close" size={16} color={palette.inkMuted} />
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : null}
                </View>

                {/* SUGESTÕES RÁPIDAS */}
                <View style={styles.quickBar}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.lg }}
                    >
                        {suggestions.map((q) => (
                            <TouchableOpacity
                                key={q}
                                style={styles.quickChip}
                                onPress={() => handleSend(q)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.quickChipText}>{q}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                {/* CONVERSA */}
                <ScrollView
                    ref={scrollRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.chatContent}
                    showsVerticalScrollIndicator={false}
                >
                    {messages.map((msg) => {
                        const isUser = msg.sender === "user";
                        return (
                            <View
                                key={msg.id}
                                style={[
                                    styles.bubbleWrap,
                                    isUser ? styles.bubbleWrapUser : styles.bubbleWrapBot,
                                ]}
                            >
                                <View
                                    style={[
                                        styles.bubble,
                                        isUser ? styles.bubbleUser : styles.bubbleBot,
                                    ]}
                                >
                                    {!isUser ? (
                                        <View style={styles.botMetaRow}>
                                            <Badge
                                                label={
                                                    msg.engine === "firebase-ai-gemini"
                                                        ? `Híbrido • ${msg.modelUsed || DEFAULT_GEMINI_MODEL} + RAG`
                                                        : "RAG Local • Offline"
                                                }
                                                icon="sparkles-outline"
                                                variant={
                                                    msg.engine === "firebase-ai-gemini"
                                                        ? "info"
                                                        : "primary"
                                                }
                                            />
                                        </View>
                                    ) : null}

                                    {msg.attachment?.uri ? (
                                        <View style={styles.msgMediaBox}>
                                            <Image
                                                source={{ uri: msg.attachment.uri }}
                                                style={styles.msgMediaThumb}
                                                resizeMode="cover"
                                            />
                                            <View style={styles.msgMediaBadge}>
                                                <Ionicons
                                                    name={
                                                        msg.attachment.mediaType === "video"
                                                            ? "videocam"
                                                            : "image"
                                                    }
                                                    size={11}
                                                    color={palette.inkInverse}
                                                />
                                                <Text style={styles.msgMediaBadgeText}>
                                                    {msg.attachment.mediaType === "video"
                                                        ? `Vídeo${msg.attachment.durationSec ? ` • ${msg.attachment.durationSec}s` : ""}`
                                                        : "Foto"}
                                                </Text>
                                            </View>
                                        </View>
                                    ) : null}

                                    <Text
                                        style={[
                                            styles.bubbleText,
                                            isUser && styles.bubbleTextUser,
                                        ]}
                                    >
                                        {renderFormattedText(msg.text, isUser)}
                                    </Text>

                                    {!isUser && msg.cloudFallbackReason === "no_api_key" ? (
                                        <TouchableOpacity
                                            style={styles.inlineActivateBtn}
                                            onPress={openConfigModal}
                                        >
                                            <Ionicons
                                                name="key-outline"
                                                size={14}
                                                color={palette.info}
                                            />
                                            <Text style={styles.inlineActivateText}>
                                                Quer respostas completas do Gemini 3.8 Flash? Cole sua chave gratuita aqui
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}

                                    {!isUser && msg.sources?.length > 0 ? (
                                        <View style={styles.sourcesBox}>
                                            <Text style={styles.sourcesTitle}>
                                                Fontes RAG consultadas:
                                            </Text>
                                            {msg.sources.map((s) => (
                                                <Text key={s.id} style={styles.sourceItem}>
                                                    • {s.title}
                                                </Text>
                                            ))}
                                        </View>
                                    ) : null}

                                    {!isUser && msg.actions?.length > 0 ? (
                                        <View style={styles.actionsRow}>
                                            {msg.actions.map((act) => (
                                                <TouchableOpacity
                                                    key={act.route}
                                                    style={styles.actionBtn}
                                                    onPress={() => router.push(act.route)}
                                                >
                                                    <Ionicons
                                                        name="arrow-forward-circle-outline"
                                                        size={15}
                                                        color={palette.inkInverse}
                                                    />
                                                    <Text style={styles.actionBtnText}>
                                                        {act.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                        );
                    })}

                    {thinking ? (
                        <View style={styles.thinkingRow}>
                            <ActivityIndicator size="small" color={palette.primary} />
                            <Text style={styles.thinkingText}>
                                {isHybridReady
                                    ? `Consultando RAG Local + ${geminiCfg.model}...`
                                    : "Consultando base RAG e contexto do criadouro..."}
                            </Text>
                        </View>
                    ) : null}
                </ScrollView>

                {/* PRÉ-VISUALIZAÇÃO DE FOTO / VÍDEO ANEXADO */}
                {pendingMedia ? (
                    <View style={styles.pendingMediaBar}>
                        <Image
                            source={{ uri: pendingMedia.uri }}
                            style={styles.pendingThumb}
                            resizeMode="cover"
                        />
                        <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                                <Badge
                                    label={
                                        pendingMedia.mediaType === "video"
                                            ? `Vídeo${pendingMedia.durationSec ? ` • ${pendingMedia.durationSec}s` : ""}`
                                            : "Imagem pronta"
                                    }
                                    icon={
                                        pendingMedia.mediaType === "video"
                                            ? "videocam-outline"
                                            : "image-outline"
                                    }
                                    variant="info"
                                />
                            </View>
                            <Text style={styles.pendingFileName} numberOfLines={1}>
                                {pendingMedia.fileName || "Mídia anexada"} — digite sua dúvida ou toque em enviar
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.pendingRemoveBtn}
                            onPress={() => setPendingMedia(null)}
                        >
                            <Ionicons name="close" size={16} color={palette.inkSecondary} />
                        </TouchableOpacity>
                    </View>
                ) : null}

                {/* BARRA DE ENTRADA COM FOTO, CÂMERA E VÍDEO */}
                <View style={styles.inputBar}>
                    <TouchableOpacity
                        style={styles.mediaIconBtn}
                        disabled={pickingMedia || thinking}
                        onPress={() => handlePickChatMedia("camera")}
                        accessibilityLabel="Tirar foto com a câmera"
                    >
                        <Ionicons name="camera-outline" size={20} color={palette.primaryDark} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.mediaIconBtn}
                        disabled={pickingMedia || thinking}
                        onPress={() => handlePickChatMedia("image")}
                        accessibilityLabel="Enviar imagem da galeria"
                    >
                        <Ionicons name="image-outline" size={20} color={palette.primaryDark} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.mediaIconBtn}
                        disabled={pickingMedia || thinking}
                        onPress={() => handlePickChatMedia("video")}
                        accessibilityLabel="Enviar vídeo curto"
                    >
                        <Ionicons name="videocam-outline" size={20} color={palette.info} />
                    </TouchableOpacity>
                    <TextInput
                        style={styles.textInput}
                        placeholder={
                            pendingMedia
                                ? "Descreva o que quer analisar na mídia (opcional)..."
                                : role === "veterinario"
                                  ? "Envie foto/vídeo ou pergunte sobre doenças, FAMACHA, parto..."
                                  : "Envie foto/vídeo ou pergunte sobre sua criação..."
                        }
                        placeholderTextColor={palette.inkMuted}
                        value={inputText}
                        onChangeText={setInputText}
                        onSubmitEditing={() => handleSend()}
                        returnKeyType="send"
                    />
                    <TouchableOpacity
                        style={[
                            styles.sendBtn,
                            ((!inputText.trim() && !pendingMedia) || thinking) && { opacity: 0.5 },
                        ]}
                        disabled={(!inputText.trim() && !pendingMedia) || thinking}
                        onPress={() => handleSend()}
                    >
                        <Ionicons name="send" size={18} color={palette.inkInverse} />
                    </TouchableOpacity>
                </View>
            </PageTransition>

            {/* MODAL DE CONFIGURAÇÃO DO MODO HÍBRIDO GEMINI */}
            <CustomModal
                modalVisible={configModalOpen}
                setModalVisible={setConfigModalOpen}
                modalTitle="Modo Híbrido — Gemini 3.8 Flash"
                footer={
                    <View style={{ gap: 8 }}>
                        <CustomButton
                            buttonText="Salvar e Ativar Modo Híbrido"
                            icon="sparkles"
                            onPress={handleSaveGeminiConfig}
                        />
                        <View style={{ flexDirection: "row", gap: 8 }}>
                            <View style={{ flex: 1 }}>
                                <CustomButton
                                    buttonText={testingGemini ? "Testando..." : "Testar Conexão"}
                                    icon="pulse-outline"
                                    iconColor={palette.primaryDark}
                                    customTouchableStyle={{
                                        backgroundColor: palette.primarySoft,
                                        borderWidth: 1,
                                        borderColor: palette.primaryBorder,
                                    }}
                                    customButtonStyle={{ color: palette.primaryDark, fontSize: 13.5 }}
                                    disabled={testingGemini}
                                    onPress={handleTestConnection}
                                />
                            </View>
                            {geminiCfg.source === "app" ? (
                                <View style={{ flex: 1 }}>
                                    <CustomButton
                                        buttonText="Remover Chave"
                                        icon="trash-outline"
                                        iconColor={palette.danger}
                                        customTouchableStyle={{
                                            backgroundColor: "#FDECEC",
                                            borderWidth: 1,
                                            borderColor: "#F5B5B5",
                                        }}
                                        customButtonStyle={{ color: palette.danger, fontSize: 13.5 }}
                                        onPress={handleRemoveAppKey}
                                    />
                                </View>
                            ) : null}
                        </View>
                    </View>
                }
            >
                <View style={{ gap: 14 }}>
                    {/* PASSO A PASSO FREE TIER */}
                    <View style={styles.guideCard}>
                        <Text style={styles.guideTitle}>
                            Como pegar sua chave gratuita (Google AI Studio):
                        </Text>
                        <Text style={styles.guideStep}>
                            1. Acesse o Google AI Studio e clique em &quot;Create API key&quot;.
                        </Text>
                        <Text style={styles.guideStep}>
                            2. Copie a chave (começa com AIza...) e cole abaixo. Ela fica somente neste aparelho; nunca coloque a chave em EXPO_PUBLIC_* ou no APK.
                        </Text>
                        <Text style={styles.guideStep}>
                            3. Ela ativa automaticamente o Chat Híbrido e a IA de Saúde por Foto/Vídeo nos prontuários.
                        </Text>
                        <TouchableOpacity
                            style={styles.studioLinkBtn}
                            onPress={() => Linking.openURL(AI_STUDIO_URL)}
                        >
                            <Ionicons name="open-outline" size={14} color={palette.info} />
                            <Text style={styles.studioLinkText}>
                                Abrir Google AI Studio (aistudio.google.com/apikey)
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* STATUS ATUAL */}
                    <View style={styles.statusRow}>
                        <Text style={styles.fieldLabel}>Status atual:</Text>
                        <Badge
                            label={
                                geminiCfg.source === "app"
                                    ? "Chave salva no aparelho"
                                    : geminiCfg.source === "env"
                                      ? "Chave ativa via .env"
                                      : "Sem chave (RAG Local)"
                            }
                            variant={geminiCfg.apiKey ? "success" : "warning"}
                        />
                    </View>

                    {/* CAMPO DA API KEY */}
                    <View>
                        <Text style={styles.fieldLabel}>
                            Chave da Gemini Developer API (opcional se já está no .env)
                        </Text>
                        <View style={styles.keyInputRow}>
                            <TextInput
                                style={styles.keyInput}
                                placeholder="Cole sua chave AIzaSy..."
                                placeholderTextColor={palette.inkMuted}
                                value={draftApiKey}
                                onChangeText={setDraftApiKey}
                                secureTextEntry={!showKeyText}
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                            <TouchableOpacity
                                style={styles.eyeBtn}
                                onPress={() => setShowKeyText((v) => !v)}
                            >
                                <Ionicons
                                    name={showKeyText ? "eye-off-outline" : "eye-outline"}
                                    size={18}
                                    color={palette.inkSecondary}
                                />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.fieldHint}>
                            A chave fica salva apenas localmente neste dispositivo. Dados pessoais (nome/e-mail/CPF) nunca são enviados ao Gemini (LGPD).
                        </Text>
                    </View>

                    {/* SELETOR DE MODELO */}
                    <View style={{ gap: 8 }}>
                        <Text style={styles.fieldLabel}>Modelo Gemini</Text>
                        {GEMINI_MODELS.map((m) => {
                            const selected = draftModel === m.id;
                            return (
                                <TouchableOpacity
                                    key={m.id}
                                    style={[
                                        styles.modelCard,
                                        selected && styles.modelCardActive,
                                    ]}
                                    onPress={() => setDraftModel(m.id)}
                                >
                                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                        <Ionicons
                                            name={selected ? "radio-button-on" : "radio-button-off"}
                                            size={18}
                                            color={selected ? palette.primary : palette.inkMuted}
                                        />
                                        <Text style={styles.modelCardTitle}>{m.label}</Text>
                                    </View>
                                    <Text style={styles.modelCardDesc}>{m.description}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* RESULTADO DO TESTE DE CONEXÃO */}
                    {testFeedback ? (
                        <View
                            style={[
                                styles.feedbackBox,
                                testFeedback.ok ? styles.feedbackOk : styles.feedbackErr,
                            ]}
                        >
                            <Ionicons
                                name={testFeedback.ok ? "checkmark-circle" : "alert-circle"}
                                size={18}
                                color={testFeedback.ok ? palette.success : palette.danger}
                            />
                            <Text
                                style={[
                                    styles.feedbackText,
                                    { color: testFeedback.ok ? palette.primaryDark : palette.danger },
                                ]}
                            >
                                {testFeedback.message}
                            </Text>
                        </View>
                    ) : null}
                </View>
            </CustomModal>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    responsiveWrap: {
        flex: 1,
        width: "100%",
        maxWidth: 880,
        alignSelf: "center",
    },
    topControls: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.sm,
        gap: 8,
    },
    roleSwitch: {
        flexDirection: "row",
        gap: 8,
    },
    roleBtn: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1.5,
        borderColor: palette.border,
    },
    roleBtnActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    roleBtnVetActive: {
        backgroundColor: palette.info,
        borderColor: palette.info,
    },
    roleBtnText: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.ink,
    },
    engineRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },
    enginePill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: "#FFF8E1",
        borderWidth: 1,
        borderColor: "#F5D07A",
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
    },
    enginePillActive: {
        backgroundColor: palette.infoSoft,
        borderColor: "#BBD6F8",
    },
    enginePillOffline: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primaryBorder,
    },
    enginePillText: {
        fontSize: 11.5,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    configPillBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.borderStrong,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
    },
    configPillText: {
        fontSize: 11.5,
        fontWeight: "800",
        color: palette.ink,
    },
    hybridBanner: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.infoSoft,
        borderWidth: 1,
        borderColor: "#BBD6F8",
        borderRadius: radius.md,
        padding: 12,
    },
    hybridBannerTitle: {
        fontSize: 12.5,
        fontWeight: "800",
        color: palette.info,
        marginBottom: 2,
    },
    hybridBannerDesc: {
        fontSize: 11.5,
        color: palette.inkSecondary,
        lineHeight: 16,
    },
    hybridBannerActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    hybridBannerBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.info,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    hybridBannerBtnText: {
        fontSize: 11.5,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    quickBar: {
        paddingBottom: spacing.sm,
    },
    quickChip: {
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.borderStrong,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    quickChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    chatContent: {
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        gap: 10,
    },
    bubbleWrap: {
        width: "100%",
    },
    bubbleWrapUser: {
        alignItems: "flex-end",
    },
    bubbleWrapBot: {
        alignItems: "flex-start",
    },
    bubble: {
        maxWidth: "90%",
        borderRadius: radius.lg,
        padding: 13,
        ...shadows.card,
    },
    bubbleUser: {
        backgroundColor: palette.primary,
        borderBottomRightRadius: 4,
    },
    bubbleBot: {
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
        borderBottomLeftRadius: 4,
    },
    botMetaRow: {
        marginBottom: 8,
        alignSelf: "flex-start",
    },
    bubbleText: {
        fontSize: 13.5,
        color: palette.ink,
        lineHeight: 20,
    },
    bubbleTextUser: {
        color: palette.inkInverse,
        fontWeight: "600",
    },
    inlineActivateBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 10,
        padding: 9,
        borderRadius: radius.md,
        backgroundColor: palette.infoSoft,
        borderWidth: 1,
        borderColor: "#BBD6F8",
    },
    inlineActivateText: {
        flex: 1,
        fontSize: 11.5,
        fontWeight: "700",
        color: palette.info,
    },
    sourcesBox: {
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    sourcesTitle: {
        fontSize: 11,
        fontWeight: "800",
        color: palette.inkMuted,
        marginBottom: 3,
    },
    sourceItem: {
        fontSize: 11.5,
        color: palette.inkSecondary,
        lineHeight: 16,
    },
    actionsRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginTop: 10,
    },
    actionBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.primary,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    actionBtnText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    thinkingRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 6,
    },
    thinkingText: {
        fontSize: 12,
        color: palette.inkMuted,
        fontWeight: "600",
    },
    inputBar: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: spacing.md,
        paddingVertical: 10,
        backgroundColor: palette.surface,
        borderTopWidth: 1,
        borderTopColor: palette.border,
    },
    mediaIconBtn: {
        width: 38,
        height: 38,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
        alignItems: "center",
        justifyContent: "center",
    },
    pendingMediaBar: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: spacing.lg,
        paddingVertical: 8,
        backgroundColor: palette.surface,
        borderTopWidth: 1,
        borderTopColor: palette.border,
    },
    pendingThumb: {
        width: 48,
        height: 48,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    pendingFileName: {
        fontSize: 11.5,
        color: palette.inkSecondary,
        marginTop: 3,
    },
    pendingRemoveBtn: {
        width: 28,
        height: 28,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        alignItems: "center",
        justifyContent: "center",
    },
    msgMediaBox: {
        position: "relative",
        marginBottom: 8,
        borderRadius: radius.md,
        overflow: "hidden",
    },
    msgMediaThumb: {
        width: 220,
        height: 150,
        borderRadius: radius.md,
        backgroundColor: "rgba(0,0,0,0.12)",
    },
    msgMediaBadge: {
        position: "absolute",
        bottom: 6,
        left: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "rgba(15, 23, 42, 0.78)",
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: radius.pill,
    },
    msgMediaBadgeText: {
        fontSize: 10.5,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    textInput: {
        flex: 1,
        height: 44,
        backgroundColor: palette.canvas,
        borderRadius: radius.pill,
        paddingHorizontal: 16,
        fontSize: 14,
        color: palette.ink,
        borderWidth: 1,
        borderColor: palette.border,
    },
    sendBtn: {
        width: 44,
        height: 44,
        borderRadius: radius.pill,
        backgroundColor: palette.primary,
        alignItems: "center",
        justifyContent: "center",
    },
    guideCard: {
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: radius.md,
        padding: 12,
        gap: 5,
    },
    guideTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 2,
    },
    guideStep: {
        fontSize: 12,
        color: palette.inkSecondary,
        lineHeight: 18,
    },
    studioLinkBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 6,
        alignSelf: "flex-start",
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: palette.infoSoft,
    },
    studioLinkText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.info,
    },
    statusRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    fieldLabel: {
        fontSize: 12.5,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 4,
    },
    keyInputRow: {
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: palette.borderStrong,
        borderRadius: radius.md,
        backgroundColor: palette.surface,
        paddingRight: 6,
    },
    keyInput: {
        flex: 1,
        height: 44,
        paddingHorizontal: 12,
        fontSize: 13.5,
        color: palette.ink,
    },
    eyeBtn: {
        padding: 8,
    },
    fieldHint: {
        fontSize: 11,
        color: palette.inkMuted,
        marginTop: 4,
        lineHeight: 15,
    },
    modelCard: {
        borderWidth: 1.5,
        borderColor: palette.border,
        borderRadius: radius.md,
        padding: 11,
        backgroundColor: palette.surface,
        gap: 3,
    },
    modelCardActive: {
        borderColor: palette.primary,
        backgroundColor: palette.primarySoft,
    },
    modelCardTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.ink,
    },
    modelCardDesc: {
        fontSize: 11.5,
        color: palette.inkSecondary,
        paddingLeft: 26,
    },
    feedbackBox: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        padding: 11,
        borderRadius: radius.md,
        borderWidth: 1,
    },
    feedbackOk: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primaryBorder,
    },
    feedbackErr: {
        backgroundColor: "#FDECEC",
        borderColor: "#F5B5B5",
    },
    feedbackText: {
        flex: 1,
        fontSize: 12,
        fontWeight: "700",
        lineHeight: 17,
    },
});
