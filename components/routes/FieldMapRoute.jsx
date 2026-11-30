import React, { useState, useMemo, useRef } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import "react-native-get-random-values";
import { v4 } from "uuid";
import { db } from "@/firebase/firebaseConfig";
import { useAuth } from "@/contexts/AuthContext";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";
import { checkNumericValues, formatDate, SPECIES_LIST, toIsoDate } from "../../functions/app";
import {
    CAUSAS_MORTE,
    TIPOS_NUTRICAO,
    calculatePaddockStockingMap,
    parseBosVoiceCommand,
} from "../../functions/fieldOperations";
import {
    captureFieldPhoto,
    captureGeoLocation,
    formatGeoCoords,
    startAudioNoteRecording,
} from "../../src/field/geoAndMedia";
import { AlertMessage } from "../../functions/Alert";
import { usePagination } from "../../hooks/usePagination";
import AnimatedPressable from "../ui/AnimatedPressable";
import Badge from "../ui/Badge";
import CustomModal from "../CustomModal";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";
import PaginationFooter from "../ui/PaginationFooter";

const LOTACAO_STYLE = {
    ideal: { bg: palette.successSoft, border: "#A7DFBE", text: palette.success, label: "Ideal" },
    atencao: { bg: palette.warningSoft, border: "#F5CF87", text: palette.warning, label: "Atenção" },
    critico: { bg: palette.dangerSoft, border: "#F4B4B4", text: palette.danger, label: "Superlotado" },
    vazio: { bg: palette.surfaceMuted, border: palette.border, text: palette.inkMuted, label: "Vazio" },
};

export default function FieldMapRoute({
    farmId,
    farm,
    filteredAnimals,
    setFilteredAnimals,
    onFarmUpdated,
}) {
    const { user } = useAuth();
    const activeAnimals = useMemo(
        () => filteredAnimals.filter((a) => a.status !== "obito"),
        [filteredAnimals]
    );
    const femeas = useMemo(() => activeAnimals.filter((a) => a.sexo !== "M"), [activeAnimals]);

    const mortes = Array.isArray(farm?.mortes) ? farm.mortes : [];
    const nutricoes = Array.isArray(farm?.nutricoes) ? farm.nutricoes : [];
    const observacoes = Array.isArray(farm?.observacoesCampo) ? farm.observacoesCampo : [];
    const pastosCadastrados = Array.isArray(farm?.pastos) ? farm.pastos : [];

    const paddockMap = useMemo(
        () =>
            calculatePaddockStockingMap({
                animals: activeAnimals,
                paddocks: pastosCadastrados,
                farmAreaHa: farm?.areaHa ?? 0,
            }),
        [activeAnimals, pastosCadastrados, farm?.areaHa]
    );

    const mortesPagination = usePagination(mortes, { pageSize: 6, resetKey: String(mortes.length) });

    // BOS — Registro por voz
    const [bosText, setBosText] = useState("");
    const bosParsed = useMemo(
        () => (bosText.trim() ? parseBosVoiceCommand(bosText) : null),
        [bosText]
    );

    // GPS & Mídia compartilhados nos modais
    const [geoCoords, setGeoCoords] = useState(null);
    const [photoUri, setPhotoUri] = useState(null);
    const [audioUri, setAudioUri] = useState(null);
    const [isRecordingAudio, setIsRecordingAudio] = useState(false);
    const audioStopRef = useRef(null);
    const [busy, setBusy] = useState(false);

    // Modal Nascimento Rápido
    const [birthModal, setBirthModal] = useState(false);
    const [birthNome, setBirthNome] = useState("");
    const [birthBrinco, setBirthBrinco] = useState("");
    const [birthEspecie, setBirthEspecie] = useState("bovino");
    const [birthSexo, setBirthSexo] = useState("F");
    const [birthPeso, setBirthPeso] = useState("35");
    const [birthPasto, setBirthPasto] = useState("Pasto Maternidade");
    const [birthMaeId, setBirthMaeId] = useState("");

    // Modal Morte
    const [deathModal, setDeathModal] = useState(false);
    const [deathAnimalId, setDeathAnimalId] = useState("");
    const [deathCausa, setDeathCausa] = useState("doenca");
    const [deathObs, setDeathObs] = useState("");

    // Modal Nutrição (direto pelo mapa)
    const [nutriModal, setNutriModal] = useState(false);
    const [nutriPasto, setNutriPasto] = useState("Pasto Geral");
    const [nutriTipo, setNutriTipo] = useState("sal_mineral");
    const [nutriQtd, setNutriQtd] = useState("");
    const [nutriUnidade, setNutriUnidade] = useState("kg");
    const [nutriObs, setNutriObs] = useState("");

    // Modal Movimentar Rebanho no Mapa
    const [mapMoveModal, setMapMoveModal] = useState(false);
    const [mapMoveOrigem, setMapMoveOrigem] = useState("");
    const [mapMoveDestino, setMapMoveDestino] = useState("");
    const [mapMoveAnimalId, setMapMoveAnimalId] = useState("__lote_inteiro__");

    // Modal Novo Pasto / Piquete
    const [paddockModal, setPaddockModal] = useState(false);
    const [paddockNome, setPaddockNome] = useState("");
    const [paddockArea, setPaddockArea] = useState("25");
    const [paddockForrageira, setPaddockForrageira] = useState("Braquiária");

    // Modal Observação com Foto, Áudio e GPS
    const [noteModal, setNoteModal] = useState(false);
    const [noteTexto, setNoteTexto] = useState("");
    const [noteAnimalId, setNoteAnimalId] = useState("");
    const [notePasto, setNotePasto] = useState("Pasto Geral");

    function resetMediaGeo() {
        setGeoCoords(null);
        setPhotoUri(null);
        setAudioUri(null);
        setIsRecordingAudio(false);
    }

    async function handleCaptureGps() {
        const res = await captureGeoLocation();
        if (res.ok && res.coords) {
            setGeoCoords(res.coords);
        } else if (res.message) {
            AlertMessage(res.message, "GPS");
        }
    }

    async function handleCapturePhoto(source = "camera") {
        const res = await captureFieldPhoto(source);
        if (res.ok && res.attachment) {
            setPhotoUri(res.attachment.uri);
        } else if (res.message) {
            AlertMessage(res.message, "Foto");
        }
    }

    async function handleToggleAudioRecording() {
        if (isRecordingAudio && audioStopRef.current) {
            const media = await audioStopRef.current();
            audioStopRef.current = null;
            setIsRecordingAudio(false);
            if (media?.uri) setAudioUri(media.uri);
            return;
        }

        const started = await startAudioNoteRecording();
        if (started.ok && started.stop) {
            audioStopRef.current = started.stop;
            setIsRecordingAudio(true);
        } else if (started.message) {
            AlertMessage(started.message, "Áudio");
        }
    }

    async function persistChanges({ animalsTransform, farmTransform }) {
        if (!user) return;
        const userDoc = doc(db, "users", user.uid);
        const snap = await getDoc(userDoc);
        const data = snap.data() || {};

        const nextAnimals = animalsTransform ? animalsTransform(data.animais || []) : data.animais || [];
        const nextFarms = farmTransform
            ? (data.fazendas || []).map((f) => (f.id === farmId ? farmTransform(f) : f))
            : data.fazendas || [];

        await updateDoc(userDoc, {
            animais: nextAnimals,
            fazendas: nextFarms,
            atualizadoEm: new Date(),
        });

        if (animalsTransform) {
            setFilteredAnimals(nextAnimals.filter((a) => a.farmId === farmId));
        }
        if (farmTransform && onFarmUpdated) {
            const updatedFarm = nextFarms.find((f) => f.id === farmId);
            if (updatedFarm) onFarmUpdated(updatedFarm);
        }
    }

    function handleExecuteBosCommand() {
        if (!bosParsed) return;
        resetMediaGeo();

        if (bosParsed.intent === "nascimento") {
            setBirthNome(bosParsed.data.nome || "");
            setBirthBrinco(bosParsed.data.brinco || "");
            setBirthEspecie(bosParsed.data.especie || "bovino");
            setBirthSexo(bosParsed.data.sexo || "F");
            setBirthPeso(String(bosParsed.data.peso || 35));
            setBirthPasto(bosParsed.data.pasto || "Pasto Maternidade");
            setBirthModal(true);
            return;
        }

        if (bosParsed.intent === "morte") {
            const ref = String(bosParsed.data.animalRef || "").toLowerCase();
            const found = activeAnimals.find(
                (a) =>
                    (a.nome || "").toLowerCase().includes(ref) ||
                    (a.brinco || "").toLowerCase() === ref
            );
            setDeathAnimalId(found?.id || activeAnimals[0]?.id || "");
            setDeathObs(bosParsed.data.motivo || "");
            setDeathModal(true);
            return;
        }

        if (bosParsed.intent === "nutricao") {
            setNutriPasto(bosParsed.data.pasto || paddockMap[0]?.nome || "Pasto Geral");
            setNutriTipo(bosParsed.data.tipo || "sal_mineral");
            setNutriQtd(String(bosParsed.data.quantidade || 10));
            setNutriUnidade(bosParsed.data.unidade || "kg");
            setNutriModal(true);
            return;
        }

        if (bosParsed.intent === "movimentacao") {
            const ref = String(bosParsed.data.animalRef || "").toLowerCase();
            const found = activeAnimals.find(
                (a) =>
                    (a.nome || "").toLowerCase().includes(ref) ||
                    (a.brinco || "").toLowerCase() === ref
            );
            setMapMoveOrigem(found?.pasto || paddockMap[0]?.nome || "Pasto Geral");
            setMapMoveDestino(bosParsed.data.destino || "");
            setMapMoveAnimalId(found?.id || "__lote_inteiro__");
            setMapMoveModal(true);
            return;
        }

        setNoteTexto(bosParsed.raw);
        setNotePasto(bosParsed.data.pasto || paddockMap[0]?.nome || "Pasto Geral");
        setNoteModal(true);
    }

    async function handleSaveBirth() {
        const pesoNum = checkNumericValues(birthPeso, true);
        if (pesoNum <= 0) {
            AlertMessage("Informe um peso ao nascer válido.");
            return;
        }

        setBusy(true);
        try {
            const today = toIsoDate(new Date());
            const mae = femeas.find((f) => f.id === birthMaeId);
            const nomeFinal =
                birthNome.trim() ||
                (birthBrinco.trim()
                    ? `Cria ${birthBrinco.trim()}`
                    : birthSexo === "F"
                      ? "Bezerra Nova"
                      : "Bezerro Novo");

            const created = {
                id: v4(),
                farmId,
                nome: nomeFinal,
                brinco: birthBrinco.trim(),
                sisbov: "",
                especie: birthEspecie,
                sexo: birthSexo,
                fase: "cria",
                status: "ativo",
                pasto: birthPasto.trim() || "Pasto Maternidade",
                raca: mae?.raca || "",
                maeId: mae?.id || null,
                maeNome: mae?.nome || "",
                dataNacimento: today,
                peso: pesoNum,
                pesoNascimento: pesoNum,
                pesoDesmama: null,
                desmamado: false,
                pesagens: [{ id: v4(), data: today, pesoKg: pesoNum }],
                obs: mae ? `Filho(a) de ${mae.nome}` : "Nascimento lançado no campo",
                cio: false,
                dataCio: "",
                prenha: false,
                dataPrenha: "",
                inseminacao: [],
                geo: geoCoords,
            };

            await persistChanges({
                animalsTransform: (all) => [created, ...all],
            });

            setBirthModal(false);
            setBirthNome("");
            setBirthBrinco("");
            setBosText("");
            resetMediaGeo();
            AlertMessage(`Nascimento de "${nomeFinal}" registrado na fase de Cria!`, "Sucesso");
        } catch (error) {
            AlertMessage(`Erro ao lançar nascimento: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleSaveDeath() {
        const target = activeAnimals.find((a) => a.id === deathAnimalId) || activeAnimals[0];
        if (!target) {
            AlertMessage("Selecione um animal ativo.");
            return;
        }

        setBusy(true);
        try {
            const causaLabel =
                CAUSAS_MORTE.find((c) => c.id === deathCausa)?.label || deathCausa;

            const deathRecord = {
                id: v4(),
                animalId: target.id,
                animalNome: target.nome,
                animalBrinco: target.brinco || "",
                especie: target.especie || "bovino",
                pasto: target.pasto || "Pasto Geral",
                causa: causaLabel,
                obs: deathObs.trim(),
                photoUri,
                audioUri,
                geo: geoCoords,
                data: toIsoDate(new Date()),
            };

            await persistChanges({
                animalsTransform: (all) =>
                    all.map((a) =>
                        a.id === target.id
                            ? { ...a, status: "obito", dataObito: deathRecord.data }
                            : a
                    ),
                farmTransform: (f) => ({
                    ...f,
                    mortes: [deathRecord, ...(f.mortes || [])],
                }),
            });

            setDeathModal(false);
            setDeathObs("");
            setBosText("");
            resetMediaGeo();
            AlertMessage(`Óbito de "${target.nome}" registrado no histórico de mortes.`, "Registrado");
        } catch (error) {
            AlertMessage(`Erro ao lançar morte: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleSaveNutrition() {
        const qtd = checkNumericValues(nutriQtd, true);
        if (qtd <= 0) {
            AlertMessage("Informe uma quantidade válida.");
            return;
        }

        setBusy(true);
        try {
            const tipoLabel =
                TIPOS_NUTRICAO.find((t) => t.id === nutriTipo)?.label || nutriTipo;
            const entry = {
                id: v4(),
                pasto: nutriPasto.trim() || "Pasto Geral",
                tipo: tipoLabel,
                quantidade: qtd,
                unidade: nutriUnidade,
                obs: nutriObs.trim(),
                geo: geoCoords,
                data: toIsoDate(new Date()),
            };

            await persistChanges({
                farmTransform: (f) => ({
                    ...f,
                    nutricoes: [entry, ...(f.nutricoes || [])],
                }),
            });

            setNutriModal(false);
            setNutriQtd("");
            setNutriObs("");
            setBosText("");
            resetMediaGeo();
            AlertMessage(`Nutrição lançada em ${entry.pasto}!`, "Nutrição Salva");
        } catch (error) {
            AlertMessage(`Erro ao lançar nutrição: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleMapMove() {
        if (!mapMoveDestino.trim()) {
            AlertMessage("Informe o pasto/piquete de destino.");
            return;
        }

        const destino = mapMoveDestino.trim();
        const animalsToMove =
            mapMoveAnimalId === "__lote_inteiro__"
                ? activeAnimals.filter((a) => (a.pasto || "Pasto Geral") === mapMoveOrigem)
                : activeAnimals.filter((a) => a.id === mapMoveAnimalId);

        if (animalsToMove.length === 0) {
            AlertMessage("Nenhum animal selecionado para movimentação.");
            return;
        }

        setBusy(true);
        try {
            const idsSet = new Set(animalsToMove.map((a) => a.id));
            const today = toIsoDate(new Date());
            const newMoves = animalsToMove.map((a) => ({
                id: v4(),
                animalId: a.id,
                animalNome: a.nome,
                animalBrinco: a.brinco || "",
                animalSisbov: a.sisbov || "",
                origem: a.pasto || mapMoveOrigem || "Pasto Geral",
                destino,
                motivo:
                    mapMoveAnimalId === "__lote_inteiro__"
                        ? "Movimentação de lote pelo mapa"
                        : "Movimentação pelo mapa",
                geo: geoCoords,
                data: today,
            }));

            await persistChanges({
                animalsTransform: (all) =>
                    all.map((a) => (idsSet.has(a.id) ? { ...a, pasto: destino } : a)),
                farmTransform: (f) => ({
                    ...f,
                    movimentacoes: [...newMoves, ...(f.movimentacoes || [])],
                }),
            });

            setMapMoveModal(false);
            setMapMoveDestino("");
            setBosText("");
            resetMediaGeo();
            AlertMessage(
                `${animalsToMove.length} animal(is) movido(s) para "${destino}"!`,
                "Mapa Atualizado"
            );
        } catch (error) {
            AlertMessage(`Erro ao movimentar no mapa: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleAddPaddock() {
        if (!paddockNome.trim()) {
            AlertMessage("Informe o nome do pasto/piquete.");
            return;
        }

        setBusy(true);
        try {
            const newPaddock = {
                id: v4(),
                nome: paddockNome.trim(),
                areaHa: checkNumericValues(paddockArea, true) || 20,
                forrageira: paddockForrageira.trim() || "Braquiária",
            };

            await persistChanges({
                farmTransform: (f) => ({
                    ...f,
                    pastos: [...(f.pastos || []), newPaddock],
                }),
            });

            setPaddockModal(false);
            setPaddockNome("");
        } catch (error) {
            AlertMessage(`Erro ao cadastrar pasto: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    async function handleSaveFieldNote() {
        if (!noteTexto.trim() && !photoUri && !audioUri) {
            AlertMessage("Escreva uma observação ou anexe foto/áudio.");
            return;
        }

        setBusy(true);
        try {
            const animal = activeAnimals.find((a) => a.id === noteAnimalId);
            const note = {
                id: v4(),
                animalId: animal?.id || null,
                animalNome: animal?.nome || "",
                pasto: notePasto,
                texto: noteTexto.trim() || "Registro multimídia de campo",
                photoUri,
                audioUri,
                geo: geoCoords,
                data: toIsoDate(new Date()),
            };

            await persistChanges({
                farmTransform: (f) => ({
                    ...f,
                    observacoesCampo: [note, ...(f.observacoesCampo || [])],
                }),
            });

            setNoteModal(false);
            setNoteTexto("");
            setBosText("");
            resetMediaGeo();
        } catch (error) {
            AlertMessage(`Erro ao salvar observação: ${error.message}`);
        } finally {
            setBusy(false);
        }
    }

    const animalsInSelectedOrigin = useMemo(
        () => activeAnimals.filter((a) => (a.pasto || "Pasto Geral") === mapMoveOrigem),
        [activeAnimals, mapMoveOrigem]
    );

    return (
        <ScrollView
            style={appStyles.container}
            contentContainerStyle={{ paddingBottom: 56 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
        >
            {/* 1. ASSISTENTE DE VOZ BOS */}
            <View style={styles.bosCard}>
                <View style={styles.bosHeader}>
                    <View style={styles.bosMicBadge}>
                        <Ionicons name="mic" size={20} color={palette.inkInverse} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.bosTitle}>BOS • Registro por Voz</Text>
                        <Text style={styles.bosSub}>
                            Toque no microfone do teclado (Android/iOS) e dite o manejo
                        </Text>
                    </View>
                </View>

                <RenderInput
                    icon="chatbubble-ellipses-outline"
                    placeholder='Ex: "Nascimento fêmea brinco 405 peso 36 kg no Pasto 01"'
                    value={bosText}
                    setValue={setBosText}
                    onSubmitEditing={handleExecuteBosCommand}
                />

                <View style={styles.bosExamplesRow}>
                    {[
                        { label: "Nascimento", cmd: "Nascimento fêmea brinco 405 peso 36 kg no Pasto 01" },
                        { label: "Nutrição", cmd: "Nutrição 15 sacos sal mineral no Pasto 02" },
                        { label: "Morte", cmd: "Morte animal Mimosa motivo doença no Pasto 01" },
                    ].map((ex) => (
                        <TouchableOpacity
                            key={ex.label}
                            style={styles.bosExampleChip}
                            onPress={() => setBosText(ex.cmd)}
                        >
                            <Text style={styles.bosExampleText}>{ex.label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {bosParsed ? (
                    <View style={styles.bosPreview}>
                        <Text style={styles.bosPreviewText}>{bosParsed.summary}</Text>
                        <CustomButton
                            buttonText="Executar comando BOS"
                            icon="flash-outline"
                            onPress={handleExecuteBosCommand}
                        />
                    </View>
                ) : null}
            </View>

            {/* 2. AÇÕES ULTRARRÁPIDAS DE CAMPO */}
            <Text style={styles.sectionTitle}>Lançamentos Rápidos de Campo</Text>
            <View style={styles.quickGrid}>
                <AnimatedPressable
                    style={[styles.quickTile, { borderColor: palette.primaryBorder }]}
                    onPress={() => {
                        resetMediaGeo();
                        setBirthModal(true);
                    }}
                    haptic
                >
                    <View style={[styles.quickIcon, { backgroundColor: palette.successSoft }]}>
                        <Ionicons name="sparkles-outline" size={20} color={palette.success} />
                    </View>
                    <Text style={styles.quickTitle}>Lançar Nascimento</Text>
                    <Text style={styles.quickSub}>Cria rápida + GPS</Text>
                </AnimatedPressable>

                <AnimatedPressable
                    style={[styles.quickTile, { borderColor: "#F5C2C2" }]}
                    onPress={() => {
                        resetMediaGeo();
                        setDeathAnimalId(activeAnimals[0]?.id || "");
                        setDeathModal(true);
                    }}
                    haptic
                >
                    <View style={[styles.quickIcon, { backgroundColor: palette.dangerSoft }]}>
                        <Ionicons name="alert-circle-outline" size={20} color={palette.danger} />
                    </View>
                    <Text style={styles.quickTitle}>Lançar Morte</Text>
                    <Text style={styles.quickSub}>{mortes.length} no histórico</Text>
                </AnimatedPressable>

                <AnimatedPressable
                    style={[styles.quickTile, { borderColor: "#F7D794" }]}
                    onPress={() => {
                        resetMediaGeo();
                        setNutriPasto(paddockMap[0]?.nome || "Pasto Geral");
                        setNutriModal(true);
                    }}
                    haptic
                >
                    <View style={[styles.quickIcon, { backgroundColor: palette.warningSoft }]}>
                        <Ionicons name="nutrition-outline" size={20} color={palette.warning} />
                    </View>
                    <Text style={styles.quickTitle}>Lançar Nutrição</Text>
                    <Text style={styles.quickSub}>Sal, ração, silagem</Text>
                </AnimatedPressable>

                <AnimatedPressable
                    style={[styles.quickTile, { borderColor: "#BAE6FD" }]}
                    onPress={() => {
                        resetMediaGeo();
                        setNotePasto(paddockMap[0]?.nome || "Pasto Geral");
                        setNoteModal(true);
                    }}
                    haptic
                >
                    <View style={[styles.quickIcon, { backgroundColor: palette.infoSoft }]}>
                        <Ionicons name="camera-outline" size={20} color={palette.info} />
                    </View>
                    <Text style={styles.quickTitle}>Obs. Foto & Áudio</Text>
                    <Text style={styles.quickSub}>Georreferenciada</Text>
                </AnimatedPressable>
            </View>

            {/* 3. MAPA DA FAZENDA — TAXA DE LOTAÇÃO, MOVIMENTAÇÃO E NUTRIÇÃO */}
            <View style={styles.headerActionRow}>
                <Text style={styles.sectionTitle}>Mapa de Pastos & Taxa de Lotação</Text>
                <AnimatedPressable
                    style={styles.smallBtn}
                    onPress={() => setPaddockModal(true)}
                    haptic
                >
                    <Ionicons name="add" size={15} color={palette.inkInverse} />
                    <Text style={styles.smallBtnText}>Pasto</Text>
                </AnimatedPressable>
            </View>

            <View style={styles.mapGrid}>
                {paddockMap.map((p) => {
                    const st = LOTACAO_STYLE[p.statusLotacao] || LOTACAO_STYLE.vazio;
                    return (
                        <View
                            key={p.id}
                            style={[
                                styles.paddockCard,
                                { backgroundColor: st.bg, borderColor: st.border },
                            ]}
                        >
                            <View style={styles.rowBetween}>
                                <Text style={styles.paddockName} numberOfLines={1}>
                                    {p.nome}
                                </Text>
                                <Text style={[styles.paddockStatus, { color: st.text }]}>
                                    {st.label}
                                </Text>
                            </View>
                            <Text style={styles.paddockMeta}>
                                {p.forrageira} • {p.areaEstimadaHa} ha
                            </Text>

                            <View style={styles.paddockStats}>
                                <Text style={styles.paddockBig}>{p.cabecas} cab.</Text>
                                <Text style={[styles.paddockUa, { color: st.text }]}>
                                    {p.uaPorHa} UA/ha • {p.cabecasPorHa} cab./ha
                                </Text>
                            </View>

                            <View style={styles.paddockActions}>
                                <TouchableOpacity
                                    style={styles.mapActionPill}
                                    onPress={() => {
                                        resetMediaGeo();
                                        setNutriPasto(p.nome);
                                        setNutriModal(true);
                                    }}
                                >
                                    <Ionicons name="nutrition-outline" size={13} color={palette.primaryDark} />
                                    <Text style={styles.mapActionText}>Nutrição</Text>
                                </TouchableOpacity>

                                {p.cabecas > 0 ? (
                                    <TouchableOpacity
                                        style={styles.mapActionPill}
                                        onPress={() => {
                                            resetMediaGeo();
                                            setMapMoveOrigem(p.nome);
                                            setMapMoveAnimalId("__lote_inteiro__");
                                            setMapMoveModal(true);
                                        }}
                                    >
                                        <Ionicons name="swap-horizontal-outline" size={13} color={palette.info} />
                                        <Text style={[styles.mapActionText, { color: palette.info }]}>
                                            Mover
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    );
                })}
            </View>

            {/* 4. HISTÓRICO COMPLETO DE MORTES */}
            <View style={styles.sectionCard}>
                <Text style={styles.cardHeading}>Histórico de Mortes ({mortes.length})</Text>
                {mortes.length === 0 ? (
                    <Text style={styles.emptyMini}>Nenhum óbito registrado nesta propriedade.</Text>
                ) : (
                    <>
                        {mortesPagination.visibleItems.map((m) => (
                            <View key={m.id} style={styles.historyRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.historyTitle}>
                                        {m.animalNome} {m.animalBrinco ? `(#${m.animalBrinco})` : ""}
                                    </Text>
                                    <Text style={styles.historySub}>
                                        {formatDate(m.data)} • {m.causa} • {m.pasto}
                                    </Text>
                                    {m.geo ? (
                                        <Text style={styles.geoTiny}>
                                            GPS: {formatGeoCoords(m.geo)}
                                        </Text>
                                    ) : null}
                                </View>
                                <Badge label="Óbito" variant="danger" />
                            </View>
                        ))}
                        <PaginationFooter
                            showingCount={mortesPagination.showingCount}
                            totalCount={mortesPagination.totalCount}
                            hasMore={mortesPagination.hasMore}
                            isLoadingMore={mortesPagination.isLoadingMore}
                            onLoadMore={mortesPagination.loadMore}
                            itemLabel="óbitos"
                        />
                    </>
                )}
            </View>

            {/* 5. ÚLTIMOS LANÇAMENTOS DE NUTRIÇÃO */}
            {nutricoes.length > 0 ? (
                <View style={styles.sectionCard}>
                    <Text style={styles.cardHeading}>Nutrição no Mapa ({nutricoes.length})</Text>
                    {nutricoes.slice(0, 6).map((n) => (
                        <View key={n.id} style={styles.historyRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.historyTitle}>
                                    {n.tipo} • {n.quantidade} {n.unidade}
                                </Text>
                                <Text style={styles.historySub}>
                                    {formatDate(n.data)} • {n.pasto}
                                </Text>
                                {n.geo ? (
                                    <Text style={styles.geoTiny}>GPS: {formatGeoCoords(n.geo)}</Text>
                                ) : null}
                            </View>
                            <Badge label={n.pasto} variant="warning" />
                        </View>
                    ))}
                </View>
            ) : null}

            {/* 6. OBSERVAÇÕES COM FOTO, ÁUDIO E GPS */}
            {observacoes.length > 0 ? (
                <View style={styles.sectionCard}>
                    <Text style={styles.cardHeading}>Observações de Campo ({observacoes.length})</Text>
                    {observacoes.slice(0, 6).map((obs) => (
                        <View key={obs.id} style={styles.noteRow}>
                            <View style={styles.rowBetween}>
                                <Text style={styles.historyTitle}>
                                    {obs.animalNome || obs.pasto || "Campo"}
                                </Text>
                                <Text style={styles.historySub}>{formatDate(obs.data)}</Text>
                            </View>
                            <Text style={styles.noteText}>{obs.texto}</Text>
                            <View style={styles.mediaBadgesRow}>
                                {obs.photoUri ? <Badge label="Foto" icon="image-outline" variant="info" /> : null}
                                {obs.audioUri ? <Badge label="Áudio" icon="mic-outline" variant="primary" /> : null}
                                {obs.geo ? (
                                    <Badge
                                        label={formatGeoCoords(obs.geo)}
                                        icon="location-outline"
                                        variant="success"
                                    />
                                ) : null}
                            </View>
                            {obs.photoUri ? (
                                <Image source={{ uri: obs.photoUri }} style={styles.thumbPhoto} />
                            ) : null}
                        </View>
                    ))}
                </View>
            ) : null}

            {/* ============== MODAL: LANÇAR NASCIMENTO RÁPIDO ============== */}
            <CustomModal
                modalVisible={birthModal}
                setModalVisible={setBirthModal}
                modalTitle="Lançar Nascimento Rápido"
            >
                <Text style={appStyles.fieldLabel}>Espécie</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={birthEspecie} onValueChange={setBirthEspecie}>
                        {SPECIES_LIST.map((sp) => (
                            <Picker.Item key={sp.id} label={sp.label} value={sp.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Sexo da Cria</Text>
                <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                    <CustomButton
                        buttonText="Fêmea"
                        onPress={() => setBirthSexo("F")}
                        customTouchableStyle={{
                            flex: 1,
                            backgroundColor: birthSexo === "F" ? palette.primary : palette.surfaceMuted,
                        }}
                        customButtonStyle={{
                            color: birthSexo === "F" ? palette.inkInverse : palette.inkSecondary,
                        }}
                    />
                    <CustomButton
                        buttonText="Macho"
                        onPress={() => setBirthSexo("M")}
                        customTouchableStyle={{
                            flex: 1,
                            backgroundColor: birthSexo === "M" ? palette.info : palette.surfaceMuted,
                        }}
                        customButtonStyle={{
                            color: birthSexo === "M" ? palette.inkInverse : palette.inkSecondary,
                        }}
                    />
                </View>

                <RenderInput
                    icon="pricetag-outline"
                    placeholder="Brinco da cria (ex: 405)"
                    value={birthBrinco}
                    setValue={setBirthBrinco}
                />
                <RenderInput
                    icon="id-card-outline"
                    placeholder="Nome (opcional — gera automático)"
                    value={birthNome}
                    setValue={setBirthNome}
                />
                <RenderInput
                    icon="scale-outline"
                    placeholder="Peso ao nascer (kg)"
                    value={birthPeso}
                    setValue={setBirthPeso}
                    keyboardType="decimal-pad"
                />
                <RenderInput
                    icon="map-outline"
                    placeholder="Pasto / Maternidade"
                    value={birthPasto}
                    setValue={setBirthPasto}
                />

                {femeas.length > 0 ? (
                    <>
                        <Text style={appStyles.fieldLabel}>Mãe / Matriz (opcional)</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={birthMaeId} onValueChange={setBirthMaeId}>
                                <Picker.Item label="Não vincular matriz" value="" />
                                {femeas.map((f) => (
                                    <Picker.Item key={f.id} label={f.nome} value={f.id} />
                                ))}
                            </Picker>
                        </View>
                    </>
                ) : null}

                <AnimatedPressable style={styles.geoBtn} onPress={handleCaptureGps} haptic>
                    <Ionicons name="location-outline" size={16} color={palette.primary} />
                    <Text style={styles.geoBtnText}>
                        {geoCoords
                            ? `GPS capturado: ${formatGeoCoords(geoCoords)}`
                            : "Georreferenciar nascimento (GPS)"}
                    </Text>
                </AnimatedPressable>

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setBirthModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Salvando..." : "Salvar Nascimento"}
                        disabled={busy}
                        onPress={handleSaveBirth}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* ============== MODAL: LANÇAR MORTE ============== */}
            <CustomModal
                modalVisible={deathModal}
                setModalVisible={setDeathModal}
                modalTitle="Lançar Morte (Óbito)"
            >
                <Text style={appStyles.fieldLabel}>Animal</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={deathAnimalId} onValueChange={setDeathAnimalId}>
                        {activeAnimals.map((a) => (
                            <Picker.Item
                                key={a.id}
                                label={`${a.nome} (${a.pasto || "Pasto Geral"})`}
                                value={a.id}
                            />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Causa do óbito</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={deathCausa} onValueChange={setDeathCausa}>
                        {CAUSAS_MORTE.map((c) => (
                            <Picker.Item key={c.id} label={c.label} value={c.id} />
                        ))}
                    </Picker>
                </View>

                <RenderInput
                    icon="document-text-outline"
                    placeholder="Observações clínicas / detalhes"
                    value={deathObs}
                    setValue={setDeathObs}
                />

                <View style={styles.mediaToolsRow}>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={() => handleCapturePhoto("camera")}>
                        <Ionicons name="camera-outline" size={16} color={palette.info} />
                        <Text style={styles.mediaToolText}>{photoUri ? "Foto ✓" : "Foto"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={handleToggleAudioRecording}>
                        <Ionicons
                            name={isRecordingAudio ? "stop-circle" : "mic-outline"}
                            size={16}
                            color={isRecordingAudio ? palette.danger : palette.primary}
                        />
                        <Text style={styles.mediaToolText}>
                            {isRecordingAudio ? "Parar" : audioUri ? "Áudio ✓" : "Áudio"}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={handleCaptureGps}>
                        <Ionicons name="location-outline" size={16} color={palette.success} />
                        <Text style={styles.mediaToolText}>{geoCoords ? "GPS ✓" : "GPS"}</Text>
                    </TouchableOpacity>
                </View>

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setDeathModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Registrando..." : "Confirmar Óbito"}
                        disabled={busy}
                        onPress={handleSaveDeath}
                        customTouchableStyle={{ flex: 1, backgroundColor: palette.danger }}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* ============== MODAL: LANÇAR NUTRIÇÃO NO MAPA ============== */}
            <CustomModal
                modalVisible={nutriModal}
                setModalVisible={setNutriModal}
                modalTitle={`Nutrição • ${nutriPasto}`}
            >
                <Text style={appStyles.fieldLabel}>Pasto / Piquete</Text>
                <RenderInput icon="map-outline" value={nutriPasto} setValue={setNutriPasto} />

                <Text style={appStyles.fieldLabel}>Tipo de nutrição</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={nutriTipo} onValueChange={setNutriTipo}>
                        {TIPOS_NUTRICAO.map((t) => (
                            <Picker.Item key={t.id} label={t.label} value={t.id} />
                        ))}
                    </Picker>
                </View>

                <View style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ flex: 1 }}>
                        <RenderInput
                            icon="scale-outline"
                            placeholder="Quantidade"
                            value={nutriQtd}
                            setValue={setNutriQtd}
                            keyboardType="decimal-pad"
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={nutriUnidade} onValueChange={setNutriUnidade}>
                                <Picker.Item label="kg" value="kg" />
                                <Picker.Item label="sacos" value="sacos" />
                                <Picker.Item label="ton" value="ton" />
                            </Picker>
                        </View>
                    </View>
                </View>

                <RenderInput
                    icon="document-text-outline"
                    placeholder="Observação do cocho (opcional)"
                    value={nutriObs}
                    setValue={setNutriObs}
                />

                <AnimatedPressable style={styles.geoBtn} onPress={handleCaptureGps} haptic>
                    <Ionicons name="location-outline" size={16} color={palette.primary} />
                    <Text style={styles.geoBtnText}>
                        {geoCoords ? `GPS: ${formatGeoCoords(geoCoords)}` : "Anexar GPS do cocho"}
                    </Text>
                </AnimatedPressable>

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setNutriModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Salvando..." : "Lançar Nutrição"}
                        disabled={busy}
                        onPress={handleSaveNutrition}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* ============== MODAL: MOVIMENTAR REBANHO NO MAPA ============== */}
            <CustomModal
                modalVisible={mapMoveModal}
                setModalVisible={setMapMoveModal}
                modalTitle={`Mover de ${mapMoveOrigem}`}
            >
                <Text style={appStyles.fieldLabel}>Selecionar lote ou animal</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={mapMoveAnimalId} onValueChange={setMapMoveAnimalId}>
                        <Picker.Item
                            label={`Mover lote inteiro (${animalsInSelectedOrigin.length} cab.)`}
                            value="__lote_inteiro__"
                        />
                        {animalsInSelectedOrigin.map((a) => (
                            <Picker.Item key={a.id} label={a.nome} value={a.id} />
                        ))}
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>Pasto / Piquete de destino</Text>
                <RenderInput
                    icon="map-outline"
                    placeholder="Ex: Pasto 04 ou Confinamento A"
                    value={mapMoveDestino}
                    setValue={setMapMoveDestino}
                />

                <AnimatedPressable style={styles.geoBtn} onPress={handleCaptureGps} haptic>
                    <Ionicons name="location-outline" size={16} color={palette.primary} />
                    <Text style={styles.geoBtnText}>
                        {geoCoords ? `GPS: ${formatGeoCoords(geoCoords)}` : "Georreferenciar movimentação"}
                    </Text>
                </AnimatedPressable>

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setMapMoveModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Movendo..." : "Confirmar no Mapa"}
                        disabled={busy}
                        onPress={handleMapMove}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* ============== MODAL: CADASTRAR PASTO / PIQUETE ============== */}
            <CustomModal
                modalVisible={paddockModal}
                setModalVisible={setPaddockModal}
                modalTitle="Novo Pasto / Piquete no Mapa"
            >
                <RenderInput
                    icon="map-outline"
                    placeholder="Nome do pasto (ex: Pasto 03 - Mombaça)"
                    value={paddockNome}
                    setValue={setPaddockNome}
                />
                <RenderInput
                    icon="resize-outline"
                    placeholder="Área em hectares (ex: 30)"
                    value={paddockArea}
                    setValue={setPaddockArea}
                    keyboardType="decimal-pad"
                />
                <RenderInput
                    icon="leaf-outline"
                    placeholder="Forrageira (ex: Braquiária, Mombaça, Tifton)"
                    value={paddockForrageira}
                    setValue={setPaddockForrageira}
                />
                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setPaddockModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText="Adicionar Pasto"
                        disabled={busy}
                        onPress={handleAddPaddock}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* ============== MODAL: OBSERVAÇÃO COM FOTO, ÁUDIO E GPS ============== */}
            <CustomModal
                modalVisible={noteModal}
                setModalVisible={setNoteModal}
                modalTitle="Observação de Campo (Foto, Áudio & GPS)"
            >
                <Text style={appStyles.fieldLabel}>Vincular a animal (opcional)</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker selectedValue={noteAnimalId} onValueChange={setNoteAnimalId}>
                        <Picker.Item label="Observação geral do pasto" value="" />
                        {activeAnimals.map((a) => (
                            <Picker.Item key={a.id} label={a.nome} value={a.id} />
                        ))}
                    </Picker>
                </View>

                <RenderInput
                    icon="map-outline"
                    placeholder="Pasto / Local"
                    value={notePasto}
                    setValue={setNotePasto}
                />
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Descreva a ocorrência observada no campo..."
                    value={noteTexto}
                    setValue={setNoteTexto}
                />

                <View style={styles.mediaToolsRow}>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={() => handleCapturePhoto("camera")}>
                        <Ionicons name="camera-outline" size={16} color={palette.info} />
                        <Text style={styles.mediaToolText}>{photoUri ? "Foto ✓" : "Câmera"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={() => handleCapturePhoto("library")}>
                        <Ionicons name="images-outline" size={16} color={palette.info} />
                        <Text style={styles.mediaToolText}>Galeria</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={handleToggleAudioRecording}>
                        <Ionicons
                            name={isRecordingAudio ? "stop-circle" : "mic-outline"}
                            size={16}
                            color={isRecordingAudio ? palette.danger : palette.primary}
                        />
                        <Text style={styles.mediaToolText}>
                            {isRecordingAudio ? "Parar" : audioUri ? "Áudio ✓" : "Áudio"}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.mediaToolBtn} onPress={handleCaptureGps}>
                        <Ionicons name="location-outline" size={16} color={palette.success} />
                        <Text style={styles.mediaToolText}>{geoCoords ? "GPS ✓" : "GPS"}</Text>
                    </TouchableOpacity>
                </View>

                {geoCoords ? (
                    <Text style={styles.geoTiny}>Coordenadas: {formatGeoCoords(geoCoords)}</Text>
                ) : null}

                <Text style={styles.emptyMini}>
                    Aviso LGPD: evite fotografar ou gravar voz de terceiros sem autorização.
                </Text>

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setNoteModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={busy ? "Salvando..." : "Salvar Observação"}
                        disabled={busy}
                        onPress={handleSaveFieldNote}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    bosCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        borderWidth: 1.5,
        borderColor: palette.primaryBorder,
        ...shadows.card,
    },
    bosHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: spacing.md,
    },
    bosMicBadge: {
        width: 42,
        height: 42,
        borderRadius: radius.pill,
        backgroundColor: palette.primary,
        alignItems: "center",
        justifyContent: "center",
    },
    bosTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
    },
    bosSub: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    bosExamplesRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },
    bosExampleChip: {
        backgroundColor: palette.primarySoft,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
    },
    bosExampleText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    bosPreview: {
        marginTop: spacing.md,
        backgroundColor: palette.canvas,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.border,
    },
    bosPreviewText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.primaryDark,
        marginBottom: 6,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    headerActionRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.sm,
    },
    smallBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: palette.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    smallBtnText: {
        color: palette.inkInverse,
        fontSize: 12,
        fontWeight: "700",
    },
    quickGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    quickTile: {
        width: "47.8%",
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: 1.5,
        ...shadows.card,
    },
    quickIcon: {
        width: 38,
        height: 38,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
    },
    quickTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
    },
    quickSub: {
        fontSize: 11,
        color: palette.inkMuted,
        marginTop: 2,
    },
    mapGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    paddockCard: {
        width: "47.8%",
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: 1.5,
    },
    rowBetween: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 4,
    },
    paddockName: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
        flex: 1,
    },
    paddockStatus: {
        fontSize: 10,
        fontWeight: "800",
        textTransform: "uppercase",
    },
    paddockMeta: {
        fontSize: 11,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    paddockStats: {
        marginVertical: 8,
    },
    paddockBig: {
        fontSize: 19,
        fontWeight: "800",
        color: palette.ink,
    },
    paddockUa: {
        fontSize: 11,
        fontWeight: "700",
        marginTop: 2,
    },
    paddockActions: {
        flexDirection: "row",
        gap: 6,
    },
    mapActionPill: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
        backgroundColor: palette.surface,
        paddingVertical: 6,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: palette.border,
    },
    mapActionText: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    sectionCard: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeading: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    emptyMini: {
        fontSize: 13,
        color: palette.inkMuted,
    },
    historyRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
        gap: 8,
    },
    historyTitle: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    historySub: {
        fontSize: 12,
        color: palette.inkMuted,
        marginTop: 2,
    },
    geoTiny: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.success,
        marginTop: 3,
    },
    noteRow: {
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.surfaceMuted,
        gap: 6,
    },
    noteText: {
        fontSize: 13,
        color: palette.inkSecondary,
        lineHeight: 19,
    },
    mediaBadgesRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },
    thumbPhoto: {
        width: "100%",
        height: 140,
        borderRadius: radius.md,
        marginTop: 4,
    },
    geoBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        borderRadius: radius.md,
        paddingVertical: 10,
        marginBottom: spacing.sm,
    },
    geoBtnText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.primaryDark,
    },
    mediaToolsRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: spacing.sm,
    },
    mediaToolBtn: {
        flex: 1,
        minWidth: 72,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        paddingVertical: 9,
        borderRadius: radius.md,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.border,
    },
    mediaToolText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.ink,
    },
});
