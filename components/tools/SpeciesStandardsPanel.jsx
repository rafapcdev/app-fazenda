import React, { useMemo, useState } from "react";
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Share,
    Platform,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import RenderInput from "../RenderInput";
import RenderInputDate from "../RenderInputDate";
import DatePickerToggle from "../DatePickerToggle";
import AnimatedPressable from "../ui/AnimatedPressable";
import Badge from "../ui/Badge";
import { AlertMessage } from "../../functions/Alert";
import { formatDate } from "../../functions/app";
import {
    DOG_FCI_GROUPS,
    classifyDogBreed,
    evaluateEpmuras,
    BOVINE_ECC_SCALE,
    EQUINE_ASSOCIATIONS,
    EQUINE_COATS,
    EQUINE_HEAD_MARKS,
    EQUINE_LEG_MARKS,
    buildEquineResenha,
    POULTRY_INCUBATION_PROFILES,
    calculateIncubationSchedule,
    calculateLayingRate,
    FAMACHA_GRADES,
    calculateSwineMetrics,
    calculateApiaryMetrics,
    calculateRabbitCycle,
} from "../../src/tools/speciesStandards";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";

const MODULES = [
    { id: "caes", label: "Cães (CBKC/FCI)", icon: "paw-outline" },
    { id: "bovinos", label: "Bovinos / Búfalos", icon: "leaf-outline" },
    { id: "equinos", label: "Equinos (Haras)", icon: "ribbon-outline" },
    { id: "aves", label: "Galinhas & Patos", icon: "egg-outline" },
    { id: "ovinos", label: "Ovinos / Caprinos", icon: "eye-outline" },
    { id: "suinos", label: "Suínos (ABCS)", icon: "nutrition-outline" },
    { id: "apiario_coelho", label: "Abelhas & Coelhos", icon: "sunny-outline" },
];

async function copyText(text, label) {
    try {
        if (Platform.OS === "web" && navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            AlertMessage(`Copiado: ${text}`, label);
            return;
        }
        await Share.share({ title: label, message: text });
    } catch {
        AlertMessage(text, label);
    }
}

export default function SpeciesStandardsPanel({ initialModule = "caes" }) {
    const [mod, setMod] = useState(
        MODULES.some((m) => m.id === initialModule) ? initialModule : "caes"
    );

    // 1. Cães CBKC/FCI
    const [dogQuery, setDogQuery] = useState("Border Collie");
    const dogMatch = useMemo(() => classifyDogBreed(dogQuery), [dogQuery]);

    // 2. Bovinos / Búfalos EPMURAS + ECC
    const [epmuras, setEpmuras] = useState({ E: 5, P: 5, M: 5, U: 4, R: 4, A: 4, S: 4 });
    const [eccScore, setEccScore] = useState(5);
    const epmurasRes = useMemo(() => evaluateEpmuras(epmuras), [epmuras]);
    const eccInfo = BOVINE_ECC_SCALE.find((e) => e.score === eccScore) || BOVINE_ECC_SCALE[4];

    // 3. Equinos ABCCMM / ABQM
    const [eqAssoc, setEqAssoc] = useState("abccmm");
    const [eqCoat, setEqCoat] = useState("tordilha");
    const [eqHead, setEqHead] = useState(EQUINE_HEAD_MARKS[1]);
    const [eqLeg, setEqLeg] = useState(EQUINE_LEG_MARKS[2]);
    const eqResenha = useMemo(
        () =>
            buildEquineResenha({
                associationId: eqAssoc,
                coatId: eqCoat,
                headMark: eqHead,
                legMark: eqLeg,
            }),
        [eqAssoc, eqCoat, eqHead, eqLeg]
    );

    // 4. Aves (Incubação & Postura)
    const [incProfile, setIncProfile] = useState("galinha");
    const [incDate, setIncDate] = useState(new Date());
    const [showIncPicker, setShowIncPicker] = useState(false);
    const [eggsDay, setEggsDay] = useState("34");
    const [hensTotal, setHensTotal] = useState("40");
    const incSchedule = useMemo(
        () => calculateIncubationSchedule(incProfile, incDate),
        [incProfile, incDate]
    );
    const laying = useMemo(
        () => calculateLayingRate(Number(eggsDay) || 0, Number(hensTotal) || 0),
        [eggsDay, hensTotal]
    );

    // 5. Ovinos / Caprinos FAMACHA
    const [famachaGrade, setFamachaGrade] = useState(2);
    const famachaInfo =
        FAMACHA_GRADES.find((f) => f.grade === famachaGrade) || FAMACHA_GRADES[0];

    // 6. Suínos ABCS
    const [swFeed, setSwFeed] = useState("240");
    const [swGain, setSwGain] = useState("95");
    const [swPfa, setSwPfa] = useState("2.4");
    const [swWeaned, setSwWeaned] = useState("12.5");
    const swineRes = useMemo(
        () =>
            calculateSwineMetrics({
                feedKg: parseFloat(swFeed.replace(",", ".")) || 0,
                weightGainKg: parseFloat(swGain.replace(",", ".")) || 0,
                littersPerYear: parseFloat(swPfa.replace(",", ".")) || 0,
                weanedPerLitter: parseFloat(swWeaned.replace(",", ".")) || 0,
            }),
        [swFeed, swGain, swPfa, swWeaned]
    );

    // 7. Apicultura & Coelhos
    const [honeyYear, setHoneyYear] = useState("360");
    const [activeHives, setActiveHives] = useState("12");
    const [totalHives, setTotalHives] = useState("14");
    const [rabbitTemp, setRabbitTemp] = useState("25");
    const apiaryRes = useMemo(
        () =>
            calculateApiaryMetrics({
                honeyKgYear: parseFloat(honeyYear.replace(",", ".")) || 0,
                activeHives: parseInt(activeHives, 10) || 0,
                totalHives: parseInt(totalHives, 10) || 0,
            }),
        [honeyYear, activeHives, totalHives]
    );
    const rabbitCycle = useMemo(
        () => calculateRabbitCycle(new Date(), parseFloat(rabbitTemp.replace(",", ".")) || 24),
        [rabbitTemp]
    );

    function adjustEpmuras(key, delta, max) {
        setEpmuras((prev) => ({
            ...prev,
            [key]: Math.max(1, Math.min(max, prev[key] + delta)),
        }));
    }

    return (
        <View>
            {/* SELETOR DE ESPÉCIE / NORMA */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.modRow}
            >
                {MODULES.map((m) => {
                    const active = mod === m.id;
                    return (
                        <AnimatedPressable
                            key={m.id}
                            style={[styles.modChip, active && styles.modChipActive]}
                            onPress={() => setMod(m.id)}
                            scaleTo={0.96}
                            haptic
                        >
                            <Ionicons
                                name={m.icon}
                                size={15}
                                color={active ? palette.inkInverse : palette.primary}
                            />
                            <Text
                                style={[
                                    styles.modChipText,
                                    active && { color: palette.inkInverse },
                                ]}
                            >
                                {m.label}
                            </Text>
                        </AnimatedPressable>
                    );
                })}
            </ScrollView>

            {/* ==================== 1. CÃES: FCI / CBKC ==================== */}
            {mod === "caes" ? (
                <View>
                    <View style={styles.heroBox}>
                        <Text style={styles.heroEyebrow}>Classificação Oficial CBKC / FCI (Grupos 1–11)</Text>
                        <Text style={styles.heroValue}>
                            {dogMatch ? dogMatch.pedigreeTag : "Digite uma raça abaixo"}
                        </Text>
                        {dogMatch ? (
                            <Text style={styles.heroSub}>
                                {dogMatch.group.name} • {dogMatch.group.functionDesc}
                            </Text>
                        ) : null}
                        {dogMatch ? (
                            <TouchableOpacity
                                style={styles.heroCopyBtn}
                                onPress={() => copyText(dogMatch.pedigreeTag, "Classificação CBKC/FCI")}
                            >
                                <Ionicons name="copy-outline" size={15} color={palette.primaryDark} />
                                <Text style={styles.heroCopyText}>Copiar código CBKC/FCI</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Consultar Raça Canina</Text>
                        <RenderInput
                            icon="search-outline"
                            placeholder="Ex: Border Collie, Rottweiler, Spitz, Bulldog Francês, American Bully..."
                            value={dogQuery}
                            setValue={setDogQuery}
                        />
                        {DOG_FCI_GROUPS.map((g) => (
                            <View key={g.group} style={styles.groupRow}>
                                <View style={styles.groupHead}>
                                    <Badge
                                        label={g.code}
                                        variant={g.exclusiveCbkc ? "warning" : "primary"}
                                    />
                                    <Text style={styles.groupName}>{g.name}</Text>
                                </View>
                                <Text style={styles.groupDesc}>{g.breeds.join(", ")}</Text>
                            </View>
                        ))}
                    </View>
                </View>
            ) : null}

            {/* ==================== 2. BOVINOS & BÚFALOS: ABCZ EPMURAS + ECC ==================== */}
            {mod === "bovinos" ? (
                <View>
                    <View style={styles.heroBox}>
                        <Text style={styles.heroEyebrow}>Avaliação Visual ABCZ — EPMURAS</Text>
                        <Text style={styles.heroValue}>{epmurasRes.code}</Text>
                        <Text style={styles.heroSub}>
                            {epmurasRes.totalPoints}/{epmurasRes.maxPoints} pts ({epmurasRes.scorePercent}%) •{" "}
                            {epmurasRes.classification}
                        </Text>
                        <TouchableOpacity
                            style={styles.heroCopyBtn}
                            onPress={() =>
                                copyText(
                                    `${epmurasRes.code} (${epmurasRes.scorePercent}% - ${epmurasRes.classification}) | ECC ${eccScore}/9`,
                                    "Código EPMURAS"
                                )
                            }
                        >
                            <Ionicons name="copy-outline" size={15} color={palette.primaryDark} />
                            <Text style={styles.heroCopyText}>Copiar código EPMURAS + ECC</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Notas EPMURAS</Text>
                        {[
                            { k: "E", label: "Estrutura Corporal", max: 6 },
                            { k: "P", label: "Precocidade de Acabamento", max: 6 },
                            { k: "M", label: "Musculosidade", max: 6 },
                            { k: "U", label: "Umbigo (Correção)", max: 6 },
                            { k: "R", label: "Característica Racial", max: 4 },
                            { k: "A", label: "Aprumos", max: 4 },
                            { k: "S", label: "Sexualidade", max: 4 },
                        ].map((item) => (
                            <View key={item.k} style={styles.stepperRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.stepTitle}>
                                        {item.k} — {item.label}
                                    </Text>
                                    <Text style={styles.stepMeta}>Escala 1 a {item.max}</Text>
                                </View>
                                <View style={styles.stepBtns}>
                                    <TouchableOpacity
                                        style={styles.stepBtn}
                                        onPress={() => adjustEpmuras(item.k, -1, item.max)}
                                    >
                                        <Text style={styles.stepBtnTxt}>-</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.stepVal}>{epmuras[item.k]}</Text>
                                    <TouchableOpacity
                                        style={styles.stepBtn}
                                        onPress={() => adjustEpmuras(item.k, 1, item.max)}
                                    >
                                        <Text style={styles.stepBtnTxt}>+</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ))}
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Escore de Condição Corporal (ECC 1–9)</Text>
                        <View style={styles.eccRow}>
                            {BOVINE_ECC_SCALE.map((e) => (
                                <TouchableOpacity
                                    key={e.score}
                                    style={[
                                        styles.eccPill,
                                        eccScore === e.score && styles.eccPillActive,
                                    ]}
                                    onPress={() => setEccScore(e.score)}
                                >
                                    <Text
                                        style={[
                                            styles.eccPillTxt,
                                            eccScore === e.score && { color: palette.inkInverse },
                                        ]}
                                    >
                                        {e.score}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <Text style={styles.eccLabel}>{eccInfo.label}</Text>
                        <Text style={styles.stepMeta}>{eccInfo.note}</Text>
                    </View>
                </View>
            ) : null}

            {/* ==================== 3. EQUINOS: ABCCMM / ABQM ==================== */}
            {mod === "equinos" ? (
                <View>
                    <View style={styles.heroBox}>
                        <Text style={styles.heroEyebrow}>Resenha Oficial de Pelagens Equinas</Text>
                        <Text style={[styles.heroValue, { fontSize: 17 }]}>{eqResenha.code}</Text>
                        <TouchableOpacity
                            style={styles.heroCopyBtn}
                            onPress={() => copyText(eqResenha.code, "Resenha Equina")}
                        >
                            <Ionicons name="copy-outline" size={15} color={palette.primaryDark} />
                            <Text style={styles.heroCopyText}>Copiar resenha oficial</Text>
                        </TouchableOpacity>
                    </View>

                    {eqResenha.warning ? (
                        <View style={styles.warnBox}>
                            <Ionicons name="warning" size={18} color={palette.danger} />
                            <Text style={styles.warnTxt}>{eqResenha.warning}</Text>
                        </View>
                    ) : null}

                    <View style={styles.card}>
                        <Text style={appStyles.fieldLabel}>Associação / Stud Book</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={eqAssoc} onValueChange={setEqAssoc}>
                                {EQUINE_ASSOCIATIONS.map((a) => (
                                    <Picker.Item key={a.id} label={a.name} value={a.id} />
                                ))}
                            </Picker>
                        </View>

                        <Text style={appStyles.fieldLabel}>Pelagem Oficial</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={eqCoat} onValueChange={setEqCoat}>
                                {EQUINE_COATS.map((c) => (
                                    <Picker.Item
                                        key={c.id}
                                        label={`${c.label} (${c.group})`}
                                        value={c.id}
                                    />
                                ))}
                            </Picker>
                        </View>

                        <Text style={appStyles.fieldLabel}>Particularidades na Cabeça</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={eqHead} onValueChange={setEqHead}>
                                {EQUINE_HEAD_MARKS.map((h) => (
                                    <Picker.Item key={h} label={h} value={h} />
                                ))}
                            </Picker>
                        </View>

                        <Text style={appStyles.fieldLabel}>Calçamentos (Membros)</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={eqLeg} onValueChange={setEqLeg}>
                                {EQUINE_LEG_MARKS.map((l) => (
                                    <Picker.Item key={l} label={l} value={l} />
                                ))}
                            </Picker>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* ==================== 4. AVES: INCUBAÇÃO & POSTURA (%) ==================== */}
            {mod === "aves" ? (
                <View>
                    <View style={styles.heroBox}>
                        <Text style={styles.heroEyebrow}>
                            Incubação Artificial • {incSchedule.profile.label}
                        </Text>
                        <Text style={styles.heroValue}>
                            Eclosão: {formatDate(incSchedule.hatchDateIso)}
                        </Text>
                        <Text style={styles.heroSub}>
                            Ovoscopia: {formatDate(incSchedule.candlingDateIso)} • Parar viragem:{" "}
                            {formatDate(incSchedule.stopTurningDateIso)}
                        </Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Parâmetros da Chocadeira</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker selectedValue={incProfile} onValueChange={setIncProfile}>
                                {POULTRY_INCUBATION_PROFILES.map((p) => (
                                    <Picker.Item key={p.id} label={p.label} value={p.id} />
                                ))}
                            </Picker>
                        </View>

                        <Text style={appStyles.fieldLabel}>Data de entrada na incubadora</Text>
                        <RenderInputDate
                            icon="calendar-outline"
                            value={formatDate(incDate)}
                            onPress={() => setShowIncPicker(true)}
                        />
                        <DatePickerToggle
                            show={showIncPicker}
                            value={incDate}
                            onChange={setIncDate}
                            onClose={() => setShowIncPicker(false)}
                        />

                        <View style={styles.infoGrid}>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Temp. Incubação</Text>
                                <Text style={styles.infoCellVal}>
                                    {incSchedule.profile.tempIncubation}
                                </Text>
                            </View>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Temp. Nascedouro</Text>
                                <Text style={styles.infoCellVal}>
                                    {incSchedule.profile.tempHatching}
                                </Text>
                            </View>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Umidade Inicial</Text>
                                <Text style={styles.infoCellVal}>
                                    {incSchedule.profile.humidityIncubation}
                                </Text>
                            </View>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Umidade Eclosão</Text>
                                <Text style={styles.infoCellVal}>
                                    {incSchedule.profile.humidityHatching}
                                </Text>
                            </View>
                        </View>
                        <Text style={styles.stepMeta}>{incSchedule.profile.notes}</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>
                            Taxa de Postura Diária: {laying.ratePercent}%
                        </Text>
                        <Text style={[styles.stepMeta, { marginBottom: 10 }]}>{laying.status}</Text>
                        <View style={styles.twoCol}>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Ovos colhidos hoje</Text>
                                <RenderInput
                                    icon="egg-outline"
                                    value={eggsDay}
                                    setValue={setEggsDay}
                                    keyboardType="number-pad"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Total de poedeiras</Text>
                                <RenderInput
                                    icon="layers-outline"
                                    value={hensTotal}
                                    setValue={setHensTotal}
                                    keyboardType="number-pad"
                                />
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* ==================== 5. OVINOS & CAPRINOS: FAMACHA ==================== */}
            {mod === "ovinos" ? (
                <View>
                    <View
                        style={[
                            styles.heroBox,
                            famachaInfo.severity === "danger"
                                ? { backgroundColor: palette.danger }
                                : famachaInfo.severity === "warning"
                                  ? { backgroundColor: palette.warning }
                                  : { backgroundColor: palette.primary },
                        ]}
                    >
                        <Text style={styles.heroEyebrow}>Método FAMACHA (Ovinos & Caprinos)</Text>
                        <Text style={styles.heroValue}>{famachaInfo.label}</Text>
                        <Text style={styles.heroSub}>
                            {famachaInfo.condition} • Conduta: {famachaInfo.action}
                        </Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>
                            Selecione a cor da mucosa ocular (conjuntiva)
                        </Text>
                        {FAMACHA_GRADES.map((g) => {
                            const active = famachaGrade === g.grade;
                            return (
                                <TouchableOpacity
                                    key={g.grade}
                                    style={[
                                        styles.famachaRow,
                                        active && styles.famachaRowActive,
                                    ]}
                                    onPress={() => setFamachaGrade(g.grade)}
                                >
                                    <View
                                        style={[
                                            styles.famachaSwatch,
                                            { backgroundColor: g.swatch },
                                        ]}
                                    />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.stepTitle}>{g.label}</Text>
                                        <Text style={styles.stepMeta}>{g.action}</Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            ) : null}

            {/* ==================== 6. SUÍNOS: ABCS ==================== */}
            {mod === "suinos" ? (
                <View>
                    <View style={styles.heroBox}>
                        <Text style={styles.heroEyebrow}>Índices Zootécnicos Suinícolas (ABCS)</Text>
                        <Text style={styles.heroValue}>
                            CA: {swineRes.ca} • DFA: {swineRes.dfa}
                        </Text>
                        <Text style={styles.heroSub}>
                            {swineRes.caStatus} • {swineRes.dfaStatus}
                        </Text>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.twoCol}>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Ração consumida (kg)</Text>
                                <RenderInput
                                    icon="nutrition-outline"
                                    value={swFeed}
                                    setValue={setSwFeed}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Ganho de peso (kg)</Text>
                                <RenderInput
                                    icon="barbell-outline"
                                    value={swGain}
                                    setValue={setSwGain}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                        </View>
                        <View style={styles.twoCol}>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Partos/Fêmea/Ano (PFA)</Text>
                                <RenderInput
                                    icon="calendar-outline"
                                    value={swPfa}
                                    setValue={setSwPfa}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Desmamados/Parto</Text>
                                <RenderInput
                                    icon="paw-outline"
                                    value={swWeaned}
                                    setValue={setSwWeaned}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}

            {/* ==================== 7. APICULTURA & CUNICULTURA ==================== */}
            {mod === "apiario_coelho" ? (
                <View>
                    <View style={styles.heroBox}>
                        <Text style={styles.heroEyebrow}>Apicultura — Produtividade Anual</Text>
                        <Text style={styles.heroValue}>
                            {apiaryRes.kgPerHive} kg/colmeia/ano ({apiaryRes.occupationPct}% ocupação)
                        </Text>
                        <Text style={styles.heroSub}>{apiaryRes.level}</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Calculadora Apícola</Text>
                        <View style={styles.twoCol}>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Mel colhido/ano (kg)</Text>
                                <RenderInput
                                    icon="sunny-outline"
                                    value={honeyYear}
                                    setValue={setHoneyYear}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={appStyles.fieldLabel}>Colmeias ativas</Text>
                                <RenderInput
                                    icon="layers-outline"
                                    value={activeHives}
                                    setValue={setActiveHives}
                                    keyboardType="number-pad"
                                />
                            </View>
                        </View>
                        <Text style={appStyles.fieldLabel}>Total de caixas no apiário</Text>
                        <RenderInput
                            icon="cube-outline"
                            value={totalHives}
                            setValue={setTotalHives}
                            keyboardType="number-pad"
                        />
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Cunicultura (Coelhos — Ciclo 31d)</Text>
                        <Text style={appStyles.fieldLabel}>Temperatura ambiente atual (°C)</Text>
                        <RenderInput
                            icon="thermometer-outline"
                            value={rabbitTemp}
                            setValue={setRabbitTemp}
                            keyboardType="decimal-pad"
                        />
                        {rabbitCycle.heatStressAlert ? (
                            <View style={styles.warnBox}>
                                <Ionicons name="warning" size={18} color={palette.danger} />
                                <Text style={styles.warnTxt}>
                                    Alerta térmico (&gt; 28°C): risco de queda na fertilidade dos reprodutores e estresse nos coelhos!
                                </Text>
                            </View>
                        ) : null}
                        <View style={styles.infoGrid}>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Palpação (+14d)</Text>
                                <Text style={styles.infoCellVal}>
                                    {formatDate(rabbitCycle.palpationDateIso)}
                                </Text>
                            </View>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Ninho (+28d)</Text>
                                <Text style={styles.infoCellVal}>
                                    {formatDate(rabbitCycle.nestBoxDateIso)}
                                </Text>
                            </View>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Parto (+31d)</Text>
                                <Text style={styles.infoCellVal}>
                                    {formatDate(rabbitCycle.birthDateIso)}
                                </Text>
                            </View>
                            <View style={styles.infoCell}>
                                <Text style={styles.infoCellLbl}>Desmama (+63d)</Text>
                                <Text style={styles.infoCellVal}>
                                    {formatDate(rabbitCycle.weaningDateIso)}
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    modRow: {
        gap: 8,
        paddingVertical: 4,
        marginBottom: spacing.md,
    },
    modChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radius.pill,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    modChipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    modChipText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    heroBox: {
        backgroundColor: palette.primary,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadows.card,
    },
    heroEyebrow: {
        fontSize: 11.5,
        fontWeight: "700",
        color: "rgba(255,255,255,0.85)",
    },
    heroValue: {
        fontSize: 22,
        fontWeight: "800",
        color: palette.inkInverse,
        marginTop: 4,
    },
    heroSub: {
        fontSize: 12.5,
        color: "rgba(255,255,255,0.9)",
        marginTop: 4,
        lineHeight: 18,
    },
    heroCopyBtn: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 6,
        backgroundColor: palette.surface,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: radius.pill,
        marginTop: 12,
    },
    heroCopyText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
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
    cardTitle: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
        marginBottom: spacing.sm,
    },
    groupRow: {
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    groupHead: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
    },
    groupName: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.ink,
        flex: 1,
    },
    groupDesc: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 3,
        lineHeight: 17,
    },
    stepperRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    stepTitle: {
        fontSize: 13.5,
        fontWeight: "700",
        color: palette.ink,
    },
    stepMeta: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    stepBtns: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    stepBtn: {
        width: 30,
        height: 30,
        borderRadius: radius.pill,
        backgroundColor: palette.primarySoft,
        alignItems: "center",
        justifyContent: "center",
    },
    stepBtnTxt: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    stepVal: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.ink,
        minWidth: 20,
        textAlign: "center",
    },
    eccRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: 10,
    },
    eccPill: {
        width: 34,
        height: 34,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.borderStrong,
        alignItems: "center",
        justifyContent: "center",
    },
    eccPillActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    eccPillTxt: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.ink,
    },
    eccLabel: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    warnBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: palette.dangerSoft,
        borderWidth: 1,
        borderColor: "#F5C2C2",
        borderRadius: radius.md,
        padding: 12,
        marginBottom: spacing.md,
    },
    warnTxt: {
        flex: 1,
        fontSize: 12.5,
        fontWeight: "700",
        color: palette.danger,
    },
    infoGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginVertical: 8,
    },
    infoCell: {
        flex: 1,
        minWidth: 135,
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 10,
        borderWidth: 1,
        borderColor: palette.border,
    },
    infoCellLbl: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkMuted,
    },
    infoCellVal: {
        fontSize: 14,
        fontWeight: "800",
        color: palette.ink,
        marginTop: 2,
    },
    twoCol: {
        flexDirection: "row",
        gap: 10,
    },
    famachaRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 10,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.border,
        marginBottom: 8,
        backgroundColor: palette.canvas,
    },
    famachaRowActive: {
        borderColor: palette.primary,
        borderWidth: 2,
        backgroundColor: palette.primarySoft,
    },
    famachaSwatch: {
        width: 32,
        height: 32,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: "rgba(0,0,0,0.12)",
    },
});
