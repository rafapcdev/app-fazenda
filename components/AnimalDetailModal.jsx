import React, { useEffect, useMemo, useState } from "react";
import {
    View,
    Text,
    Dimensions,
    Image,
    TouchableOpacity,
    ActivityIndicator,
    StyleSheet,
} from "react-native";
import { LineChart } from "react-native-chart-kit";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import CustomModal from "./CustomModal";
import PublishMarketplaceModal from "./marketplace/PublishMarketplaceModal";
import Badge from "./ui/Badge";
import CustomButton from "./CustomButton";
import RenderInput from "./RenderInput";
import AnimatedPressable from "./ui/AnimatedPressable";
import { appStyles, palette, radius, spacing } from "../styles/app";
import {
    formatDate,
    getSpeciesInfo,
    isSisbovSpecies,
    resolveFarmCriadouroInfo,
} from "../functions/app";
import {
    calculateAnimalGMD,
    formatDecimalBR,
    getFaseLabel,
    weightToArrobas,
} from "../functions/livestock";
import { buildAnimalWeightEvolution } from "../functions/fieldOperations";
import { formatGeoCoords } from "../src/field/geoAndMedia";
import { pickAnimalMedia } from "../src/field/mediaCapture";
import {
    ANATOMICAL_AREAS,
    DISEASE_SEVERITY_OPTIONS,
    DISEASE_STATUS_OPTIONS,
    createDiseaseRecord,
    createMedicationRecord,
    buildAnimalLifeTimeline,
    analyzeAnimalMediaHealth,
} from "../src/ai/animalHealthAi";
import { hydrateGeminiConfig } from "../src/ai/geminiConfig";
import {
    buildAnimalMedicalRecordPdfData,
    exportDocumentToPdf,
} from "../src/export/pdfExporter";
import { AlertMessage } from "../functions/Alert";

const DETAIL_TABS = [
    { id: "resumo", label: "Resumo", icon: "trending-up-outline" },
    { id: "saude", label: "Doenças & Remédios", icon: "medkit-outline" },
    { id: "ia", label: "IA Foto/Vídeo", icon: "sparkles-outline" },
    { id: "vida", label: "Vida", icon: "time-outline" },
];

export default function AnimalDetailModal({
    animal,
    visible,
    onClose,
    farmNotes = [],
    farmName,
    farm = null,
    onQuickWeigh,
    onUpdateAnimal,
}) {
    const [tab, setTab] = useState("resumo");
    const [saving, setSaving] = useState(false);
    const [marketModalOpen, setMarketModalOpen] = useState(false);

    useEffect(() => {
        if (visible) {
            hydrateGeminiConfig();
        }
    }, [visible]);

    // Formulário Inline: Nova Doença
    const [showDiseaseForm, setShowDiseaseForm] = useState(false);
    const [disNome, setDisNome] = useState("");
    const [disData, setDisData] = useState(() => new Date().toISOString().slice(0, 10));
    const [disGravidade, setDisGravidade] = useState("moderada");
    const [disStatus, setDisStatus] = useState("em_tratamento");
    const [disSintomas, setDisSintomas] = useState("");
    const [disVet, setDisVet] = useState("");

    // Formulário Inline: Novo Remédio / Vacina
    const [showMedForm, setShowMedForm] = useState(false);
    const [medNome, setMedNome] = useState("");
    const [medData, setMedData] = useState(() => new Date().toISOString().slice(0, 10));
    const [medMotivo, setMedMotivo] = useState("");
    const [medDoenca, setMedDoenca] = useState("");
    const [medDose, setMedDose] = useState("");
    const [medCarencia, setMedCarencia] = useState("0");
    const [medVet, setMedVet] = useState("");

    // Análise IA por Foto / Vídeo
    const [aiMedia, setAiMedia] = useState(null);
    const [aiArea, setAiArea] = useState("geral");
    const [aiSintomas, setAiSintomas] = useState("");
    const [aiRunning, setAiRunning] = useState(false);
    const [latestAiResult, setLatestAiResult] = useState(null);

    const doencas = useMemo(
        () => (Array.isArray(animal?.historicoDoencas) ? animal.historicoDoencas : []),
        [animal?.historicoDoencas]
    );
    const medicamentos = useMemo(
        () =>
            Array.isArray(animal?.historicoMedicamentos) ? animal.historicoMedicamentos : [],
        [animal?.historicoMedicamentos]
    );
    const analisesIa = useMemo(
        () => (Array.isArray(animal?.historicoAnalisesIa) ? animal.historicoAnalisesIa : []),
        [animal?.historicoAnalisesIa]
    );
    const timeline = useMemo(
        () => (animal ? buildAnimalLifeTimeline(animal) : []),
        [animal]
    );

    if (!animal) return null;

    const { width } = Dimensions.get("window");
    const species = getSpeciesInfo(animal.especie);
    const gmd = calculateAnimalGMD(animal);
    const arrobas = weightToArrobas(animal.peso || 0, 50);
    const evolution = buildAnimalWeightEvolution(animal);
    const animalNotes = (Array.isArray(farmNotes) ? farmNotes : []).filter(
        (n) => n.animalId === animal.id
    );

    async function persistAnimalChanges(patch) {
        if (!onUpdateAnimal) return false;
        setSaving(true);
        try {
            const updated = { ...animal, ...patch };
            return await onUpdateAnimal(updated);
        } finally {
            setSaving(false);
        }
    }

    async function handleAddDisease() {
        if (!disNome.trim()) {
            AlertMessage("Informe o nome da doença ou ocorrência clínica.");
            return;
        }
        const rec = createDiseaseRecord({
            nome: disNome,
            dataInicio: disData,
            gravidade: disGravidade,
            status: disStatus,
            sintomas: disSintomas,
            veterinario: disVet,
        });
        const ok = await persistAnimalChanges({
            historicoDoencas: [rec, ...doencas],
        });
        if (ok) {
            setShowDiseaseForm(false);
            setDisNome("");
            setDisSintomas("");
            setDisVet("");
        }
    }

    async function handleToggleDiseaseStatus(diseaseId) {
        const next = doencas.map((d) =>
            d.id === diseaseId
                ? {
                      ...d,
                      status: d.status === "recuperado" ? "em_tratamento" : "recuperado",
                  }
                : d
        );
        await persistAnimalChanges({ historicoDoencas: next });
    }

    async function handleAddMedication() {
        if (!medNome.trim() || !medMotivo.trim()) {
            AlertMessage("Informe o nome do remédio/vacina e o motivo (por quê tomou).");
            return;
        }
        const rec = createMedicationRecord({
            remedio: medNome,
            dataAplicacao: medData,
            motivo: medMotivo,
            doencaRelacionada: medDoenca,
            dose: medDose,
            carenciaDias: medCarencia,
            veterinario: medVet,
        });
        const ok = await persistAnimalChanges({
            historicoMedicamentos: [rec, ...medicamentos],
        });
        if (ok) {
            setShowMedForm(false);
            setMedNome("");
            setMedMotivo("");
            setMedDoenca("");
            setMedDose("");
            setMedCarencia("0");
            setMedVet("");
        }
    }

    async function handleCaptureHealthMedia(preferCamera) {
        try {
            const captured = await pickAnimalMedia({ allowVideo: true, preferCamera });
            if (captured) {
                setAiMedia(captured);
            }
        } catch (err) {
            AlertMessage(err.message, "Captura de Foto/Vídeo");
        }
    }

    async function handleRunHealthAi() {
        if (!aiMedia && !aiSintomas.trim()) {
            AlertMessage(
                "Anexe uma foto/vídeo do animal ou descreva os sinais observados para rodar a análise."
            );
            return;
        }
        setAiRunning(true);
        try {
            const analysis = await analyzeAnimalMediaHealth({
                animal,
                area: aiArea,
                sintomas: aiSintomas,
                mediaType: aiMedia?.mediaType || "image",
                mediaPreviewUri: aiMedia?.uri,
                imageBase64: aiMedia?.base64,
                mimeType: aiMedia?.mimeType,
            });
            setLatestAiResult(analysis);
            await persistAnimalChanges({
                historicoAnalisesIa: [analysis, ...analisesIa],
            });
        } catch (err) {
            AlertMessage(`Erro na análise IA: ${err.message}`);
        } finally {
            setAiRunning(false);
        }
    }

    async function handleExportMedicalPdf() {
        try {
            await exportDocumentToPdf(
                buildAnimalMedicalRecordPdfData({
                    farmName,
                    animal,
                    speciesLabel: species.label,
                })
            );
        } catch (err) {
            AlertMessage(`Erro ao exportar prontuário PDF: ${err.message}`);
        }
    }

    return (
        <CustomModal
            modalVisible={visible}
            setModalVisible={(v) => {
                if (!v) onClose?.();
            }}
            modalTitle={`Prontuário • ${animal.nome}`}
            onRequestClose={onClose}
        >
            {/* CABEÇALHO DO ANIMAL COM FOTO E EXPORTAÇÃO PDF */}
            <View style={styles.animalHero}>
                {animal.fotoUri ? (
                    <Image source={{ uri: animal.fotoUri }} style={styles.heroPhoto} />
                ) : (
                    <View style={styles.heroPhotoFallback}>
                        <Ionicons name="paw" size={26} color={palette.primary} />
                    </View>
                )}
                <View style={{ flex: 1 }}>
                    <Text style={styles.heroName}>{animal.nome}</Text>
                    <Text style={styles.heroSub}>
                        {species.label}
                        {animal.raca ? ` • ${animal.raca}` : ""}
                    </Text>
                    <View style={styles.badgesRow}>
                        <Badge
                            label={
                                resolveFarmCriadouroInfo({ especiePadrao: animal.especie })
                                    .phaseLabels?.[animal.fase || "cria"] ||
                                getFaseLabel(animal.fase)
                            }
                            variant="primary"
                        />
                        {animal.codigoEms ? (
                            <Badge label={`EMS ${animal.codigoEms}`} variant="info" />
                        ) : null}
                        {isSisbovSpecies(animal.especie) && animal.sisbov ? (
                            <Badge label={`SISBOV ${animal.sisbov}`} variant="neutral" />
                        ) : null}
                    </View>
                </View>
                <TouchableOpacity
                    style={styles.pdfMiniBtn}
                    onPress={handleExportMedicalPdf}
                    activeOpacity={0.8}
                >
                    <Ionicons name="document-text-outline" size={16} color={palette.inkInverse} />
                    <Text style={styles.pdfMiniTxt}>PDF</Text>
                </TouchableOpacity>
            </View>

            {/* SUB-ABAS DO PRONTUÁRIO */}
            <View style={styles.tabStrip}>
                {DETAIL_TABS.map((t) => {
                    const active = tab === t.id;
                    return (
                        <AnimatedPressable
                            key={t.id}
                            style={[styles.tabPill, active && styles.tabPillActive]}
                            onPress={() => setTab(t.id)}
                            scaleTo={0.96}
                            haptic
                        >
                            <Ionicons
                                name={t.icon}
                                size={14}
                                color={active ? palette.inkInverse : palette.inkSecondary}
                            />
                            <Text
                                style={[
                                    styles.tabPillText,
                                    active && { color: palette.inkInverse },
                                ]}
                            >
                                {t.label}
                            </Text>
                        </AnimatedPressable>
                    );
                })}
            </View>

            {/* ==================== ABA 1: RESUMO & PESO ==================== */}
            {tab === "resumo" ? (
                <View>
                    <View style={styles.kpiRow}>
                        <View style={styles.kpiBox}>
                            <Text style={styles.kpiLabel}>Peso Atual</Text>
                            <Text style={styles.kpiValue}>{animal.peso || 0} kg</Text>
                            <Text style={styles.kpiSub}>
                                {isSisbovSpecies(animal.especie)
                                    ? `${formatDecimalBR(arrobas, 1)} @`
                                    : species.label.split(" ")[0]}
                            </Text>
                        </View>
                        <View style={styles.kpiBox}>
                            <Text style={styles.kpiLabel}>GMD</Text>
                            <Text style={styles.kpiValue}>
                                {gmd !== null
                                    ? `${gmd >= 0 ? "+" : ""}${formatDecimalBR(gmd, 2)}`
                                    : "—"}
                            </Text>
                            <Text style={styles.kpiSub}>kg/dia</Text>
                        </View>
                        <View style={styles.kpiBox}>
                            <Text style={styles.kpiLabel}>Prontuário</Text>
                            <Text style={styles.kpiValue}>
                                {doencas.length + medicamentos.length}
                            </Text>
                            <Text style={styles.kpiSub}>registros</Text>
                        </View>
                    </View>

                    <Text style={styles.sectionHeading}>Evolução de Peso</Text>
                    {evolution.weights.length >= 2 ? (
                        <View style={styles.chartWrap}>
                            <LineChart
                                data={{
                                    labels: evolution.labels,
                                    datasets: [{ data: evolution.weights }],
                                }}
                                width={Math.min(Math.max(width - 84, 240), 520)}
                                height={180}
                                yAxisSuffix="kg"
                                bezier
                                chartConfig={{
                                    backgroundColor: palette.surface,
                                    backgroundGradientFrom: palette.surface,
                                    backgroundGradientTo: palette.canvas,
                                    decimalPlaces: 0,
                                    color: (opacity = 1) => `rgba(31, 94, 59, ${opacity})`,
                                    labelColor: () => palette.inkSecondary,
                                    propsForDots: {
                                        r: "4",
                                        strokeWidth: "2",
                                        stroke: palette.primary,
                                    },
                                }}
                                style={{ borderRadius: radius.md }}
                            />
                        </View>
                    ) : (
                        <View style={styles.infoBox}>
                            <Ionicons name="trending-up-outline" size={18} color={palette.primary} />
                            <Text style={styles.infoText}>
                                Registre ao menos 2 pesagens em datas diferentes para exibir a curva de evolução e o GMD.
                            </Text>
                        </View>
                    )}

                    {animal.geo ? (
                        <View style={styles.infoBox}>
                            <Ionicons name="location-outline" size={16} color={palette.success} />
                            <Text style={styles.infoText}>
                                Georreferenciamento: {formatGeoCoords(animal.geo)}
                            </Text>
                        </View>
                    ) : null}

                    {animalNotes.length > 0 ? (
                        <View style={styles.listCard}>
                            <Text style={styles.subHeading}>Observações de Campo</Text>
                            {animalNotes.map((n) => (
                                <View key={n.id} style={styles.noteItem}>
                                    <Text style={styles.rowDate}>{formatDate(n.data)}</Text>
                                    <Text style={styles.noteText}>{n.texto}</Text>
                                    {n.photoUri ? (
                                        <Image source={{ uri: n.photoUri }} style={styles.photo} />
                                    ) : null}
                                </View>
                            ))}
                        </View>
                    ) : null}

                    {onQuickWeigh ? (
                        <CustomButton
                            buttonText="Registrar Nova Pesagem"
                            icon="scale-outline"
                            onPress={() => {
                                onClose?.();
                                onQuickWeigh(animal);
                            }}
                        />
                    ) : null}

                    {farm ? (
                        <CustomButton
                            buttonText="Anunciar Animal no Mercado FarmCare"
                            icon="storefront-outline"
                            customTouchableStyle={{ backgroundColor: palette.info }}
                            onPress={() => setMarketModalOpen(true)}
                        />
                    ) : null}
                </View>
            ) : null}

            {/* ==================== ABA 2: DOENÇAS & REMÉDIOS ==================== */}
            {tab === "saude" ? (
                <View>
                    <View style={styles.dualBtnRow}>
                        <CustomButton
                            buttonText="+ Doença"
                            icon="bandage-outline"
                            customTouchableStyle={{
                                flex: 1,
                                marginTop: 0,
                                backgroundColor: palette.danger,
                            }}
                            onPress={() => {
                                setShowMedForm(false);
                                setShowDiseaseForm((v) => !v);
                            }}
                        />
                        <CustomButton
                            buttonText="+ Remédio / Vacina"
                            icon="medkit-outline"
                            customTouchableStyle={{ flex: 1, marginTop: 0 }}
                            onPress={() => {
                                setShowDiseaseForm(false);
                                setShowMedForm((v) => !v);
                            }}
                        />
                    </View>

                    {/* FORMULÁRIO INLINE: NOVA DOENÇA */}
                    {showDiseaseForm ? (
                        <View style={styles.formBox}>
                            <Text style={styles.formTitle}>Registrar Doença / Ocorrência</Text>
                            <RenderInput
                                icon="bandage-outline"
                                placeholder="Nome da doença (ex: Mastite, Otite, Tristeza Parasitária)"
                                value={disNome}
                                setValue={setDisNome}
                            />
                            <RenderInput
                                icon="calendar-outline"
                                placeholder="Data (AAAA-MM-DD)"
                                value={disData}
                                setValue={setDisData}
                            />
                            <View style={appStyles.pickerContainer}>
                                <Picker selectedValue={disGravidade} onValueChange={setDisGravidade}>
                                    {DISEASE_SEVERITY_OPTIONS.map((o) => (
                                        <Picker.Item
                                            key={o.id}
                                            label={`Gravidade: ${o.label}`}
                                            value={o.id}
                                        />
                                    ))}
                                </Picker>
                            </View>
                            <View style={appStyles.pickerContainer}>
                                <Picker selectedValue={disStatus} onValueChange={setDisStatus}>
                                    {DISEASE_STATUS_OPTIONS.map((o) => (
                                        <Picker.Item
                                            key={o.id}
                                            label={`Status: ${o.label}`}
                                            value={o.id}
                                        />
                                    ))}
                                </Picker>
                            </View>
                            <RenderInput
                                icon="pulse-outline"
                                placeholder="Sintomas observados (ex: febre, secreção, apatia)"
                                value={disSintomas}
                                setValue={setDisSintomas}
                            />
                            <RenderInput
                                icon="person-outline"
                                placeholder="Médico Veterinário / CRMV (opcional)"
                                value={disVet}
                                setValue={setDisVet}
                            />
                            <CustomButton
                                buttonText={saving ? "Salvando..." : "Salvar Doença"}
                                disabled={saving}
                                onPress={handleAddDisease}
                            />
                        </View>
                    ) : null}

                    {/* FORMULÁRIO INLINE: NOVO REMÉDIO / VACINA */}
                    {showMedForm ? (
                        <View style={styles.formBox}>
                            <Text style={styles.formTitle}>
                                Registrar Remédio / Vacina (Quando e Por Quê)
                            </Text>
                            <RenderInput
                                icon="medkit-outline"
                                placeholder="Nome do remédio ou vacina (ex: Ivermectina, V10, Terramicina)"
                                value={medNome}
                                setValue={setMedNome}
                            />
                            <RenderInput
                                icon="calendar-outline"
                                placeholder="Quando tomou (AAAA-MM-DD)"
                                value={medData}
                                setValue={setMedData}
                            />
                            <RenderInput
                                icon="help-circle-outline"
                                placeholder="Por quê tomou? (ex: Tratamento de verminose / Reforço anual)"
                                value={medMotivo}
                                setValue={setMedMotivo}
                            />
                            <RenderInput
                                icon="bandage-outline"
                                placeholder="Doença relacionada (opcional)"
                                value={medDoenca}
                                setValue={setMedDoenca}
                            />
                            <RenderInput
                                icon="flask-outline"
                                placeholder="Dose e via (ex: 5 ml subcutânea)"
                                value={medDose}
                                setValue={setMedDose}
                            />
                            <RenderInput
                                icon="time-outline"
                                placeholder="Período de carência em dias (ex: 14)"
                                value={medCarencia}
                                setValue={setMedCarencia}
                                keyboardType="number-pad"
                            />
                            <RenderInput
                                icon="person-outline"
                                placeholder="Veterinário responsável (opcional)"
                                value={medVet}
                                setValue={setMedVet}
                            />
                            <CustomButton
                                buttonText={saving ? "Salvando..." : "Salvar Medicamento"}
                                disabled={saving}
                                onPress={handleAddMedication}
                            />
                        </View>
                    ) : null}

                    <Text style={styles.sectionHeading}>
                        Doenças que já pegou ({doencas.length})
                    </Text>
                    {doencas.length === 0 ? (
                        <Text style={styles.emptyMini}>
                            Nenhuma doença registrada até o momento.
                        </Text>
                    ) : (
                        doencas.map((d) => (
                            <View key={d.id} style={styles.recordCard}>
                                <View style={styles.recordHead}>
                                    <Text style={styles.recordTitle}>{d.nome}</Text>
                                    <TouchableOpacity
                                        onPress={() => handleToggleDiseaseStatus(d.id)}
                                    >
                                        <Badge
                                            label={
                                                d.status === "recuperado"
                                                    ? "Recuperado ↻"
                                                    : `${d.gravidade.toUpperCase()} • Em trat. ↻`
                                            }
                                            variant={
                                                d.status === "recuperado" ? "primary" : "danger"
                                            }
                                        />
                                    </TouchableOpacity>
                                </View>
                                <Text style={styles.recordMeta}>
                                    Data: {formatDate(d.dataInicio)}
                                    {d.veterinario ? ` • Vet.: ${d.veterinario}` : ""}
                                </Text>
                                {d.sintomas ? (
                                    <Text style={styles.recordBody}>Sintomas: {d.sintomas}</Text>
                                ) : null}
                            </View>
                        ))
                    )}

                    <Text style={[styles.sectionHeading, { marginTop: 12 }]}>
                        Remédios e Vacinas ({medicamentos.length})
                    </Text>
                    {medicamentos.length === 0 ? (
                        <Text style={styles.emptyMini}>
                            Nenhum remédio ou vacina registrado ainda.
                        </Text>
                    ) : (
                        medicamentos.map((m) => (
                            <View key={m.id} style={styles.recordCard}>
                                <View style={styles.recordHead}>
                                    <Text style={styles.recordTitle}>{m.remedio}</Text>
                                    <Badge
                                        label={formatDate(m.dataAplicacao)}
                                        variant="info"
                                    />
                                </View>
                                <Text style={styles.recordBody}>
                                    <Text style={{ fontWeight: "800" }}>Por quê:</Text> {m.motivo}
                                </Text>
                                <Text style={styles.recordMeta}>
                                    {m.dose ? `Dose: ${m.dose} • ` : ""}
                                    {m.doencaRelacionada ? `Doença: ${m.doencaRelacionada} • ` : ""}
                                    {m.carenciaDias > 0
                                        ? `Carência: ${m.carenciaDias} dias`
                                        : "Sem carência"}
                                </Text>
                            </View>
                        ))
                    )}
                </View>
            ) : null}

            {/* ==================== ABA 3: ANÁLISE IA POR FOTO / VÍDEO ==================== */}
            {tab === "ia" ? (
                <View>
                    <View style={styles.aiIntroBox}>
                        <Ionicons name="sparkles" size={18} color={palette.primaryDark} />
                        <Text style={styles.aiIntroText}>
                            Envie uma <Text style={{ fontWeight: "800" }}>foto ou vídeo</Text> de{" "}
                            {animal.nome}. A IA especialista em saúde animal analisa a mídia junto ao
                            histórico de doenças e remédios do prontuário.
                        </Text>
                    </View>

                    <View style={styles.dualBtnRow}>
                        <CustomButton
                            buttonText="Câmera (Foto/Vídeo)"
                            icon="camera-outline"
                            customTouchableStyle={{ flex: 1, marginTop: 0 }}
                            onPress={() => handleCaptureHealthMedia(true)}
                        />
                        <CustomButton
                            buttonText="Galeria / Arquivo"
                            icon="videocam-outline"
                            customTouchableStyle={{
                                flex: 1,
                                marginTop: 0,
                                backgroundColor: palette.info,
                            }}
                            onPress={() => handleCaptureHealthMedia(false)}
                        />
                    </View>

                    {aiMedia ? (
                        <View style={styles.mediaPreviewCard}>
                            <Image source={{ uri: aiMedia.uri }} style={styles.aiMediaImg} />
                            <View style={{ flex: 1 }}>
                                <Badge
                                    label={
                                        aiMedia.mediaType === "video"
                                            ? `VÍDEO (${aiMedia.durationSec || "?"}s — frame extraído)`
                                            : "FOTO PRONTA"
                                    }
                                    variant="primary"
                                />
                                <Text style={styles.recordMeta} numberOfLines={1}>
                                    {aiMedia.fileName}
                                </Text>
                                <TouchableOpacity onPress={() => setAiMedia(null)}>
                                    <Text style={{ fontSize: 12, color: palette.danger, fontWeight: "700", marginTop: 4 }}>
                                        Trocar mídia
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : null}

                    <Text style={appStyles.fieldLabel}>Região / foco da análise</Text>
                    <View style={appStyles.pickerContainer}>
                        <Picker selectedValue={aiArea} onValueChange={setAiArea}>
                            {ANATOMICAL_AREAS.map((a) => (
                                <Picker.Item key={a.id} label={a.label} value={a.id} />
                            ))}
                        </Picker>
                    </View>

                    <Text style={appStyles.fieldLabel}>
                        Sinais ou sintomas observados (opcional, aumenta precisão)
                    </Text>
                    <RenderInput
                        icon="pulse-outline"
                        placeholder="Ex: olho pálido, ferida na pata, secreção nasal, apatia..."
                        value={aiSintomas}
                        setValue={setAiSintomas}
                    />

                    <CustomButton
                        buttonText={
                            aiRunning
                                ? "Analisando saúde com IA Veterinária..."
                                : "Analisar Saúde do Animal com IA"
                        }
                        icon="sparkles-outline"
                        disabled={aiRunning}
                        onPress={handleRunHealthAi}
                    />

                    {aiRunning ? (
                        <ActivityIndicator
                            size="small"
                            color={palette.primary}
                            style={{ marginVertical: 10 }}
                        />
                    ) : null}

                    {/* RESULTADO MAIS RECENTE OU HISTÓRICO DE ANÁLISES IA */}
                    {(latestAiResult ? [latestAiResult, ...analisesIa.filter((x) => x.id !== latestAiResult.id)] : analisesIa).map(
                        (res) => (
                            <View key={res.id} style={styles.aiResultCard}>
                                <View style={styles.recordHead}>
                                    <Badge
                                        label={res.urgenciaLabel}
                                        variant={
                                            res.nivelUrgencia === "alta"
                                                ? "danger"
                                                : res.nivelUrgencia === "moderada"
                                                  ? "warning"
                                                  : "primary"
                                        }
                                    />
                                    <Badge
                                        label={
                                            res.engine === "gemini-multimodal"
                                                ? "Gemini Visão"
                                                : "IA Vet Local"
                                        }
                                        variant="info"
                                    />
                                </View>

                                <Text style={styles.recordMeta}>
                                    {formatDate(res.data)} •{" "}
                                    {res.mediaType === "video" ? "Vídeo" : "Foto"} • {res.areaLabel}
                                </Text>

                                {res.mediaPreviewUri ? (
                                    <Image
                                        source={{ uri: res.mediaPreviewUri }}
                                        style={styles.photo}
                                    />
                                ) : null}

                                <Text style={styles.recordBody}>{res.resumoClinico}</Text>

                                {res.alertasHistorico?.length > 0 ? (
                                    <View style={styles.aiAlertSubBox}>
                                        <Text style={styles.aiSubHead}>
                                            Alertas cruzados com o Prontuário:
                                        </Text>
                                        {res.alertasHistorico.map((al, i) => (
                                            <Text key={i} style={styles.aiBulletWarn}>
                                                • {al}
                                            </Text>
                                        ))}
                                    </View>
                                ) : null}

                                {res.hipotesesTecnicas?.length > 0 ? (
                                    <View style={{ marginTop: 8 }}>
                                        <Text style={styles.aiSubHead}>Hipóteses técnicas:</Text>
                                        {res.hipotesesTecnicas.map((h, i) => (
                                            <Text key={i} style={styles.aiBullet}>
                                                • {h}
                                            </Text>
                                        ))}
                                    </View>
                                ) : null}

                                {res.cuidadosImediatos?.length > 0 ? (
                                    <View style={{ marginTop: 8 }}>
                                        <Text style={styles.aiSubHead}>Cuidados imediatos:</Text>
                                        {res.cuidadosImediatos.map((c, i) => (
                                            <Text key={i} style={styles.aiBullet}>
                                                • {c}
                                            </Text>
                                        ))}
                                    </View>
                                ) : null}

                                <Text style={styles.crmvNote}>
                                    ⚕️ Apoio de triagem por IA (CRMV): não substitui exame clínico presencial nem prescrição veterinária.
                                </Text>
                            </View>
                        )
                    )}
                </View>
            ) : null}

            {/* ==================== ABA 4: LINHA DO TEMPO DE VIDA ==================== */}
            {tab === "vida" ? (
                <View>
                    <Text style={styles.sectionHeading}>
                        Histórico Completo de Vida ({timeline.length} eventos)
                    </Text>
                    {timeline.map((ev) => (
                        <View key={ev.id} style={styles.timelineItem}>
                            <View style={styles.timelineDot} />
                            <View style={{ flex: 1 }}>
                                <View style={styles.recordHead}>
                                    <Text style={styles.recordTitle}>{ev.titulo}</Text>
                                    {ev.badge ? <Badge label={ev.badge} variant="primary" /> : null}
                                </View>
                                <Text style={styles.recordMeta}>{formatDate(ev.data) || ev.data}</Text>
                                {ev.detalhe ? (
                                    <Text style={styles.recordBody}>{ev.detalhe}</Text>
                                ) : null}
                            </View>
                        </View>
                    ))}
                </View>
            ) : null}

            <PublishMarketplaceModal
                modalVisible={marketModalOpen}
                setModalVisible={setMarketModalOpen}
                mode="animal"
                animal={animal}
                farm={farm}
            />
        </CustomModal>
    );
}

const styles = StyleSheet.create({
    animalHero: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: palette.canvas,
        borderRadius: radius.lg,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.border,
        marginBottom: spacing.md,
    },
    heroPhoto: {
        width: 64,
        height: 64,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
    },
    heroPhotoFallback: {
        width: 60,
        height: 60,
        borderRadius: radius.md,
        backgroundColor: palette.primarySoft,
        alignItems: "center",
        justifyContent: "center",
    },
    heroName: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
    },
    heroSub: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 1,
    },
    badgesRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 5,
        marginTop: 5,
    },
    pdfMiniBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: palette.primary,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: radius.pill,
    },
    pdfMiniTxt: {
        fontSize: 11.5,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    tabStrip: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: spacing.md,
    },
    tabPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
    },
    tabPillActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    tabPillText: {
        fontSize: 11.5,
        fontWeight: "800",
        color: palette.inkSecondary,
    },
    kpiRow: {
        flexDirection: "row",
        gap: 8,
        marginBottom: spacing.md,
    },
    kpiBox: {
        flex: 1,
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 10,
        borderWidth: 1,
        borderColor: palette.border,
        alignItems: "center",
    },
    kpiLabel: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    kpiValue: {
        fontSize: 17,
        fontWeight: "800",
        color: palette.ink,
        marginTop: 2,
    },
    kpiSub: {
        fontSize: 11,
        color: palette.inkSecondary,
    },
    sectionHeading: {
        fontSize: 14.5,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 8,
    },
    subHeading: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.inkSecondary,
        marginBottom: 6,
    },
    chartWrap: {
        alignItems: "center",
        marginBottom: spacing.md,
    },
    infoBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: palette.primarySoft,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
    },
    infoText: {
        fontSize: 12,
        color: palette.primaryDark,
        flex: 1,
        fontWeight: "600",
    },
    listCard: {
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.border,
    },
    rowDate: {
        fontSize: 12,
        color: palette.inkSecondary,
        fontWeight: "600",
    },
    noteItem: {
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
        gap: 4,
    },
    noteText: {
        fontSize: 13,
        color: palette.ink,
    },
    photo: {
        width: "100%",
        height: 130,
        borderRadius: radius.sm,
        marginTop: 6,
    },
    dualBtnRow: {
        flexDirection: "row",
        gap: 8,
        marginBottom: spacing.md,
    },
    formBox: {
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        marginBottom: spacing.md,
    },
    formTitle: {
        fontSize: 13.5,
        fontWeight: "800",
        color: palette.primaryDark,
        marginBottom: 8,
    },
    recordCard: {
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.border,
        marginBottom: 8,
    },
    recordHead: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
        flexWrap: "wrap",
    },
    recordTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
    },
    recordMeta: {
        fontSize: 11.5,
        color: palette.inkMuted,
        marginTop: 3,
    },
    recordBody: {
        fontSize: 12.5,
        color: palette.inkSecondary,
        marginTop: 5,
        lineHeight: 18,
    },
    emptyMini: {
        fontSize: 12.5,
        color: palette.inkMuted,
        fontStyle: "italic",
        marginBottom: 10,
    },
    aiIntroBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: palette.primarySoft,
        borderRadius: radius.md,
        padding: 12,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    aiIntroText: {
        flex: 1,
        fontSize: 12.5,
        color: palette.primaryDark,
        lineHeight: 18,
    },
    mediaPreviewCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 10,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        marginBottom: spacing.md,
    },
    aiMediaImg: {
        width: 72,
        height: 72,
        borderRadius: radius.sm,
    },
    aiResultCard: {
        backgroundColor: palette.canvas,
        borderRadius: radius.lg,
        padding: 13,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
        marginTop: spacing.md,
    },
    aiAlertSubBox: {
        backgroundColor: palette.warningSoft,
        borderRadius: radius.sm,
        padding: 9,
        marginTop: 8,
    },
    aiSubHead: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: 3,
    },
    aiBullet: {
        fontSize: 12,
        color: palette.inkSecondary,
        lineHeight: 17,
        marginTop: 2,
    },
    aiBulletWarn: {
        fontSize: 12,
        color: palette.warning,
        fontWeight: "700",
        lineHeight: 17,
        marginTop: 2,
    },
    crmvNote: {
        fontSize: 11,
        color: palette.inkMuted,
        fontStyle: "italic",
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: palette.border,
    },
    timelineItem: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
    },
    timelineDot: {
        width: 10,
        height: 10,
        borderRadius: radius.pill,
        backgroundColor: palette.primary,
        marginTop: 5,
    },
});
