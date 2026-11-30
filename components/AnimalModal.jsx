import {
    Modal,
    Text,
    View,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    TouchableOpacity,
    Image,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import RenderInput from "../components/RenderInput";
import { useRef, useState } from "react";
import CustomButton from "../components/CustomButton";
import RenderInputDate from "./RenderInputDate";
import { appStyles, palette, radius } from "../styles/app";
import DatePickerToggle from "./DatePickerToggle";
import {
    formatDate,
    transformToDate,
    getSpeciesInfo,
    resolveFarmCriadouroInfo,
    getAllowedSpeciesForFarm,
    isSisbovSpecies,
    getFarmPhaseOptions,
} from "../functions/app";
import { FASES_LIST } from "../functions/livestock";
import {
    EMS_FEDERATIONS,
    EMS_COATS,
    EMS_EYES,
    getBreedsForFederation,
    buildEmsCode,
} from "../src/tools/emsCatalog";
import { pickAnimalMedia } from "../src/field/mediaCapture";
import { AlertMessage } from "../functions/Alert";
import AnimatedPressable from "./ui/AnimatedPressable";

export default function AnimalModal({
    modalVisible,
    setModalVisible,
    animal,
    setAnimal,
    farm = null,
    isEditing = false,
    titleSubmitButton,
    onSubmit,
    onPressCancel,
}) {
    const brincoRef = useRef(null);
    const sisbovRef = useRef(null);
    const racaRef = useRef(null);
    const pastoRef = useRef(null);
    const weightRef = useRef(null);
    const obsRef = useRef(null);
    const [showDateCio, setShowDateCio] = useState(false);
    const [showDatePrenha, setShowDatePrenha] = useState(false);
    const [showBirthDate, setShowBirthDate] = useState(false);
    const [emsBreed, setEmsBreed] = useState("BSH");
    const [emsCoat, setEmsCoat] = useState("n");
    const [emsEye, setEmsEye] = useState("62");

    const isFemale = animal.sexo !== "M";
    const faseAtual = animal.fase || "cria";
    const emsFederation = animal.federacaoEms || "fife";
    const emsBreeds = getBreedsForFederation(emsFederation);

    function applyEmsSelection(nextFed, nextBreed, nextCoat, nextEye) {
        const res = buildEmsCode({
            federation: nextFed,
            breedCode: nextBreed,
            coatCode: nextCoat,
            eyeCode: nextEye,
        });
        setAnimal({
            ...animal,
            federacaoEms: nextFed,
            codigoEms: res.code,
            raca: res.breed?.name || animal.raca,
        });
    }
    const criadouroInfo = resolveFarmCriadouroInfo(farm);
    const allowedSpecies = getAllowedSpeciesForFarm(
        farm,
        isEditing ? animal.especie : null
    );
    const isSingleSpecies = allowedSpecies.length === 1;
    const effectiveSpeciesId =
        allowedSpecies.some((s) => s.id === animal.especie)
            ? animal.especie
            : allowedSpecies[0]?.id || criadouroInfo.defaultSpecies;
    const currentSpeciesInfo = getSpeciesInfo(effectiveSpeciesId);
    const suggestedBreeds = Array.isArray(currentSpeciesInfo?.breeds)
        ? currentSpeciesInfo.breeds
        : [];
    const showSisbov = isSisbovSpecies(effectiveSpeciesId);
    const phaseOptions = getFarmPhaseOptions(farm);

    async function handlePickPhoto(preferCamera) {
        try {
            const media = await pickAnimalMedia({ allowVideo: false, preferCamera });
            if (media?.uri) {
                setAnimal({ ...animal, fotoUri: media.uri });
            }
        } catch (err) {
            AlertMessage(err.message, "Foto do Animal");
        }
    }

    function handleCancel() {
        setModalVisible(false);
        if (typeof onPressCancel === "function") {
            onPressCancel();
        }
    }

    return (
        <Modal
            visible={modalVisible}
            transparent
            animationType="slide"
            onRequestClose={handleCancel}
        >
            <KeyboardAvoidingView
                style={appStyles.modalOverlay}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <View style={appStyles.modalContent}>
                    <View style={appStyles.modalHandle} />
                    <View style={appStyles.modalHeaderRow}>
                        <Text style={appStyles.modalTitle}>
                            {isEditing
                                ? `Editar ${criadouroInfo.animalNoun}`
                                : `Novo ${criadouroInfo.animalNoun}`}
                        </Text>
                        <TouchableOpacity
                            onPress={handleCancel}
                            style={styles.closeBtn}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Ionicons name="close" size={20} color={palette.inkSecondary} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                        <Text style={appStyles.fieldLabel}>Foto do Animal (opcional)</Text>
                        <View style={styles.photoPickerCard}>
                            {animal.fotoUri ? (
                                <View style={styles.photoPreviewWrap}>
                                    <Image
                                        source={{ uri: animal.fotoUri }}
                                        style={styles.photoPreviewImg}
                                    />
                                    <TouchableOpacity
                                        style={styles.removePhotoBtn}
                                        onPress={() => setAnimal({ ...animal, fotoUri: "" })}
                                    >
                                        <Ionicons name="trash-outline" size={15} color={palette.danger} />
                                        <Text style={styles.removePhotoText}>Remover foto</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <View style={styles.photoPlaceholder}>
                                    <Ionicons
                                        name="camera-outline"
                                        size={26}
                                        color={palette.primary}
                                    />
                                    <Text style={styles.photoPlaceholderText}>
                                        Tire uma foto ou escolha da galeria para o prontuário
                                    </Text>
                                </View>
                            )}
                            <View style={styles.photoBtnRow}>
                                <TouchableOpacity
                                    style={styles.photoActionBtn}
                                    onPress={() => handlePickPhoto(true)}
                                >
                                    <Ionicons
                                        name="camera-outline"
                                        size={16}
                                        color={palette.inkInverse}
                                    />
                                    <Text style={styles.photoActionText}>Tirar Foto</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        styles.photoActionBtn,
                                        { backgroundColor: palette.info },
                                    ]}
                                    onPress={() => handlePickPhoto(false)}
                                >
                                    <Ionicons
                                        name="images-outline"
                                        size={16}
                                        color={palette.inkInverse}
                                    />
                                    <Text style={styles.photoActionText}>Galeria</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <Text style={appStyles.fieldLabel}>Espécie do Criadouro</Text>
                        {isSingleSpecies ? (
                            <View
                                style={[
                                    styles.lockedSpeciesCard,
                                    {
                                        backgroundColor: criadouroInfo.accentBg,
                                        borderColor: criadouroInfo.accentColor + "44",
                                    },
                                ]}
                            >
                                <Ionicons
                                    name={criadouroInfo.icon || "paw-outline"}
                                    size={18}
                                    color={criadouroInfo.accentColor}
                                />
                                <View style={{ flex: 1 }}>
                                    <Text
                                        style={[
                                            styles.lockedSpeciesTitle,
                                            { color: criadouroInfo.accentColor },
                                        ]}
                                    >
                                        {currentSpeciesInfo.label}
                                    </Text>
                                    <Text style={styles.lockedSpeciesSub}>
                                        {criadouroInfo.label} • gestação {currentSpeciesInfo.gestationDays} dias
                                    </Text>
                                </View>
                            </View>
                        ) : (
                            <View style={appStyles.pickerContainer}>
                                <Picker
                                    selectedValue={effectiveSpeciesId}
                                    onValueChange={(especie) =>
                                        setAnimal({ ...animal, especie, raca: "" })
                                    }
                                >
                                    {allowedSpecies.map((sp) => (
                                        <Picker.Item
                                            key={sp.id}
                                            label={`${sp.label} • gestação ${sp.gestationDays}d`}
                                            value={sp.id}
                                        />
                                    ))}
                                </Picker>
                            </View>
                        )}

                        {effectiveSpeciesId === "outro" ? (
                            <RenderInput
                                icon={"time-outline"}
                                placeholder={"Dias de gestação (ex: 150)"}
                                value={String(animal.gestacaoDiasCustom ?? "")}
                                setValue={(text) =>
                                    setAnimal({ ...animal, gestacaoDiasCustom: text })
                                }
                                isPassword={false}
                                keyboardType={"number-pad"}
                            />
                        ) : null}

                        {effectiveSpeciesId === "felino" ? (
                            <View style={styles.emsBox}>
                                <View style={styles.emsHeaderRow}>
                                    <Ionicons
                                        name="sparkles-outline"
                                        size={16}
                                        color={palette.primaryDark}
                                    />
                                    <Text style={styles.emsTitle}>
                                        Código EMS Felino (FIFe / WCF / FIFE-br / TICA)
                                    </Text>
                                </View>

                                <View style={styles.emsFedRow}>
                                    {EMS_FEDERATIONS.map((fed) => {
                                        const active = emsFederation === fed.id;
                                        return (
                                            <TouchableOpacity
                                                key={fed.id}
                                                style={[
                                                    styles.emsFedChip,
                                                    active && styles.emsFedChipActive,
                                                ]}
                                                onPress={() =>
                                                    applyEmsSelection(
                                                        fed.id,
                                                        emsBreed,
                                                        emsCoat,
                                                        emsEye
                                                    )
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        styles.emsFedText,
                                                        active && { color: palette.inkInverse },
                                                    ]}
                                                >
                                                    {fed.shortName}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <View style={appStyles.pickerContainer}>
                                    <Picker
                                        selectedValue={emsBreed}
                                        onValueChange={(val) => {
                                            setEmsBreed(val);
                                            applyEmsSelection(
                                                emsFederation,
                                                val,
                                                emsCoat,
                                                emsEye
                                            );
                                        }}
                                    >
                                        {emsBreeds.map((b) => (
                                            <Picker.Item
                                                key={b.code}
                                                label={`${b.name} (${b.code})`}
                                                value={b.code}
                                            />
                                        ))}
                                    </Picker>
                                </View>

                                <View style={appStyles.pickerContainer}>
                                    <Picker
                                        selectedValue={emsCoat}
                                        onValueChange={(val) => {
                                            setEmsCoat(val);
                                            applyEmsSelection(
                                                emsFederation,
                                                emsBreed,
                                                val,
                                                emsEye
                                            );
                                        }}
                                    >
                                        {EMS_COATS.map((c) => (
                                            <Picker.Item
                                                key={c.code}
                                                label={`${c.code} — ${c.label}`}
                                                value={c.code}
                                            />
                                        ))}
                                    </Picker>
                                </View>

                                {emsFederation !== "tica" ? (
                                    <View style={appStyles.pickerContainer}>
                                        <Picker
                                            selectedValue={emsEye}
                                            onValueChange={(val) => {
                                                setEmsEye(val);
                                                applyEmsSelection(
                                                    emsFederation,
                                                    emsBreed,
                                                    emsCoat,
                                                    val
                                                );
                                            }}
                                        >
                                            {EMS_EYES.map((e) => (
                                                <Picker.Item
                                                    key={e.code || "none"}
                                                    label={e.label}
                                                    value={e.code}
                                                />
                                            ))}
                                        </Picker>
                                    </View>
                                ) : null}

                                <RenderInput
                                    icon={"ribbon-outline"}
                                    placeholder={"Código EMS gerado (ex: BSH n 62)"}
                                    value={animal.codigoEms || ""}
                                    setValue={(text) => setAnimal({ ...animal, codigoEms: text })}
                                    isPassword={false}
                                />
                            </View>
                        ) : null}

                        <Text style={appStyles.fieldLabel}>Fase / Categoria</Text>
                        <View style={styles.phaseGrid}>
                            {phaseOptions.map((f) => {
                                const active = faseAtual === f.id;
                                return (
                                    <AnimatedPressable
                                        key={f.id}
                                        onPress={() => setAnimal({ ...animal, fase: f.id })}
                                        style={[
                                            styles.phasePill,
                                            active ? styles.phaseActive : styles.phaseInactive,
                                        ]}
                                        scaleTo={0.95}
                                        haptic
                                    >
                                        <Text
                                            style={[
                                                styles.phaseText,
                                                active && { color: palette.inkInverse },
                                            ]}
                                        >
                                            {f.label}
                                        </Text>
                                    </AnimatedPressable>
                                );
                            })}
                        </View>

                        <Text style={appStyles.fieldLabel}>Sexo</Text>
                        <View style={styles.segmentRow}>
                            <AnimatedPressable
                                onPress={() => setAnimal({ ...animal, sexo: "F" })}
                                style={[
                                    styles.segmentPill,
                                    isFemale ? styles.segmentFemaleActive : styles.segmentInactive,
                                ]}
                                haptic
                            >
                                <Ionicons
                                    name="female-outline"
                                    size={17}
                                    color={isFemale ? palette.inkInverse : palette.inkSecondary}
                                />
                                <Text
                                    style={[
                                        styles.segmentText,
                                        isFemale && { color: palette.inkInverse },
                                    ]}
                                >
                                    Fêmea (Matriz)
                                </Text>
                            </AnimatedPressable>

                            <AnimatedPressable
                                onPress={() =>
                                    setAnimal({
                                        ...animal,
                                        sexo: "M",
                                        cio: false,
                                        prenha: false,
                                    })
                                }
                                style={[
                                    styles.segmentPill,
                                    !isFemale ? styles.segmentMaleActive : styles.segmentInactive,
                                ]}
                                haptic
                            >
                                <Ionicons
                                    name="male-outline"
                                    size={17}
                                    color={!isFemale ? palette.inkInverse : palette.inkSecondary}
                                />
                                <Text
                                    style={[
                                        styles.segmentText,
                                        !isFemale && { color: palette.inkInverse },
                                    ]}
                                >
                                    Macho
                                </Text>
                            </AnimatedPressable>
                        </View>

                        <Text style={appStyles.fieldLabel}>Identificação & Localização</Text>
                        <RenderInput
                            icon={"id-card-outline"}
                            placeholder={`Nome do ${criadouroInfo.animalNoun.toLowerCase()}`}
                            value={animal.nome}
                            setValue={(text) => setAnimal({ ...animal, nome: text })}
                            isPassword={false}
                            keyboardType={"default"}
                            onSubmitEditing={() => brincoRef.current?.focus()}
                        />

                        <RenderInput
                            icon={"pricetag-outline"}
                            placeholder={criadouroInfo.idTagPlaceholder}
                            value={animal.brinco || ""}
                            setValue={(text) => setAnimal({ ...animal, brinco: text })}
                            isPassword={false}
                            keyboardType={"default"}
                            ref={brincoRef}
                            onSubmitEditing={() =>
                                showSisbov ? sisbovRef.current?.focus() : racaRef.current?.focus()
                            }
                        />

                        {showSisbov ? (
                            <RenderInput
                                icon={"barcode-outline"}
                                placeholder={"Código SISBOV 15 dígitos (opcional)"}
                                value={animal.sisbov || ""}
                                setValue={(text) => setAnimal({ ...animal, sisbov: text })}
                                isPassword={false}
                                keyboardType={"number-pad"}
                                ref={sisbovRef}
                                onSubmitEditing={() => racaRef.current?.focus()}
                            />
                        ) : null}

                        <RenderInput
                            icon={"paw-outline"}
                            placeholder={`Raça de ${currentSpeciesInfo.label.split(" ")[0]} (selecione abaixo ou digite)`}
                            value={animal.raca || ""}
                            setValue={(text) => setAnimal({ ...animal, raca: text })}
                            isPassword={false}
                            keyboardType={"default"}
                            ref={racaRef}
                            onSubmitEditing={() => pastoRef.current?.focus()}
                        />

                        {suggestedBreeds.length > 0 ? (
                            <View style={styles.breedsSection}>
                                <Text style={styles.breedsHint}>
                                    Raças sugeridas ({currentSpeciesInfo.label.split(" ")[0]}):
                                </Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.breedsRow}
                                >
                                    {suggestedBreeds.map((breed) => {
                                        const isSelected =
                                            (animal.raca || "").trim().toLowerCase() ===
                                            breed.toLowerCase();
                                        return (
                                            <AnimatedPressable
                                                key={breed}
                                                onPress={() =>
                                                    setAnimal({ ...animal, raca: breed })
                                                }
                                                style={[
                                                    styles.breedChip,
                                                    isSelected && styles.breedChipActive,
                                                ]}
                                                scaleTo={0.95}
                                                haptic
                                            >
                                                <Text
                                                    style={[
                                                        styles.breedChipText,
                                                        isSelected && styles.breedChipTextActive,
                                                    ]}
                                                >
                                                    {breed}
                                                </Text>
                                            </AnimatedPressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        ) : null}

                        <RenderInput
                            icon={"map-outline"}
                            placeholder={criadouroInfo.locationPlaceholder}
                            value={animal.pasto || ""}
                            setValue={(text) => setAnimal({ ...animal, pasto: text })}
                            isPassword={false}
                            keyboardType={"default"}
                            ref={pastoRef}
                            onSubmitEditing={() => weightRef.current?.focus()}
                        />

                        <Text style={appStyles.fieldLabel}>Data de nascimento</Text>
                        <RenderInputDate
                            icon={"calendar-clear-outline"}
                            placeholder={"Data de nascimento"}
                            value={formatDate(animal.dataNacimento)}
                            editable={false}
                            onPress={() => setShowBirthDate(true)}
                        />

                        <DatePickerToggle
                            show={showBirthDate}
                            value={transformToDate(animal.dataNacimento) || new Date()}
                            onChange={(date) => setAnimal({ ...animal, dataNacimento: date })}
                            onClose={() => setShowBirthDate(false)}
                        />

                        <Text style={appStyles.fieldLabel}>Peso atual e observações</Text>
                        <RenderInput
                            placeholder="Peso atual (kg)"
                            icon={"barbell-outline"}
                            value={String(animal.peso ?? "")}
                            setValue={(text) => setAnimal({ ...animal, peso: text })}
                            keyboardType="decimal-pad"
                            isPassword={false}
                            ref={weightRef}
                            onSubmitEditing={() => obsRef.current?.focus()}
                        />

                        {faseAtual === "cria" ? (
                            <View style={styles.criaBox}>
                                <Text style={styles.criaHeading}>Desenvolvimento da Fase de Cria</Text>
                                <RenderInput
                                    placeholder="Peso ao nascer (kg - opcional)"
                                    icon={"scale-outline"}
                                    value={String(animal.pesoNascimento ?? "")}
                                    setValue={(text) =>
                                        setAnimal({ ...animal, pesoNascimento: text })
                                    }
                                    keyboardType="decimal-pad"
                                    isPassword={false}
                                />
                                <RenderInput
                                    placeholder="Peso à desmama (kg - opcional)"
                                    icon={"trending-up-outline"}
                                    value={String(animal.pesoDesmama ?? "")}
                                    setValue={(text) =>
                                        setAnimal({
                                            ...animal,
                                            pesoDesmama: text,
                                            desmamado: text.trim().length > 0 ? true : animal.desmamado,
                                        })
                                    }
                                    keyboardType="decimal-pad"
                                    isPassword={false}
                                />
                                <AnimatedPressable
                                    style={[
                                        styles.desmamaToggle,
                                        animal.desmamado && styles.desmamaToggleActive,
                                    ]}
                                    onPress={() =>
                                        setAnimal({ ...animal, desmamado: !animal.desmamado })
                                    }
                                    haptic
                                >
                                    <Ionicons
                                        name={
                                            animal.desmamado
                                                ? "checkbox"
                                                : "square-outline"
                                        }
                                        size={20}
                                        color={
                                            animal.desmamado
                                                ? palette.primary
                                                : palette.inkMuted
                                        }
                                    />
                                    <Text style={styles.desmamaText}>
                                        Animal já desmamado
                                    </Text>
                                </AnimatedPressable>
                            </View>
                        ) : null}

                        <RenderInput
                            placeholder="Observações (opcional)"
                            icon={"document-text-outline"}
                            value={animal.obs}
                            setValue={(text) => setAnimal({ ...animal, obs: text })}
                            keyboardType="default"
                            isPassword={false}
                            ref={obsRef}
                        />

                        {isFemale ? (
                            <>
                                <Text style={appStyles.fieldLabel}>Status reprodutivo</Text>
                                <View style={styles.toggleRow}>
                                    <AnimatedPressable
                                        style={[
                                            styles.toggleCard,
                                            animal.cio && styles.toggleCardWarning,
                                        ]}
                                        onPress={() => {
                                            const nextCio = !animal.cio;
                                            setAnimal({
                                                ...animal,
                                                cio: nextCio,
                                                dataCio: nextCio
                                                    ? transformToDate(animal.dataCio) || new Date()
                                                    : animal.dataCio,
                                            });
                                            setShowDateCio(nextCio);
                                        }}
                                        haptic
                                    >
                                        <Ionicons
                                            name="flame-outline"
                                            size={20}
                                            color={animal.cio ? palette.warning : palette.inkMuted}
                                        />
                                        <Text
                                            style={[
                                                styles.toggleTitle,
                                                animal.cio && { color: palette.warning },
                                            ]}
                                        >
                                            Em Cio: {animal.cio ? "Sim" : "Não"}
                                        </Text>
                                        {animal.cio ? (
                                            <Text style={styles.toggleSub}>
                                                {formatDate(animal.dataCio)}
                                            </Text>
                                        ) : null}
                                    </AnimatedPressable>

                                    <DatePickerToggle
                                        show={showDateCio}
                                        value={transformToDate(animal.dataCio) || new Date()}
                                        onChange={(date) => setAnimal({ ...animal, dataCio: date })}
                                        onClose={() => setShowDateCio(false)}
                                    />

                                    <AnimatedPressable
                                        style={[
                                            styles.toggleCard,
                                            animal.prenha && styles.toggleCardSuccess,
                                        ]}
                                        onPress={() => {
                                            const nextPrenha = !animal.prenha;
                                            setAnimal({
                                                ...animal,
                                                prenha: nextPrenha,
                                                dataPrenha: nextPrenha
                                                    ? transformToDate(animal.dataPrenha) || new Date()
                                                    : animal.dataPrenha,
                                            });
                                            setShowDatePrenha(nextPrenha);
                                        }}
                                        haptic
                                    >
                                        <Ionicons
                                            name="heart-outline"
                                            size={20}
                                            color={animal.prenha ? palette.success : palette.inkMuted}
                                        />
                                        <Text
                                            style={[
                                                styles.toggleTitle,
                                                animal.prenha && { color: palette.success },
                                            ]}
                                        >
                                            Prenha: {animal.prenha ? "Sim" : "Não"}
                                        </Text>
                                        {animal.prenha ? (
                                            <Text style={styles.toggleSub}>
                                                {formatDate(animal.dataPrenha)}
                                            </Text>
                                        ) : null}
                                    </AnimatedPressable>

                                    <DatePickerToggle
                                        show={showDatePrenha}
                                        value={transformToDate(animal.dataPrenha) || new Date()}
                                        onChange={(date) =>
                                            setAnimal({ ...animal, dataPrenha: date })
                                        }
                                        onClose={() => setShowDatePrenha(false)}
                                    />
                                </View>
                            </>
                        ) : null}

                        <View style={appStyles.modalActionsButtons}>
                            <CustomButton
                                buttonText={"Cancelar"}
                                onPress={handleCancel}
                                customTouchableStyle={appStyles.customTouchableStyleCancel}
                                customButtonStyle={appStyles.customButtonStyleCancel}
                            />
                            <CustomButton
                                buttonText={titleSubmitButton}
                                onPress={onSubmit}
                                customTouchableStyle={appStyles.customTouchableStyleSubmit}
                                customButtonStyle={appStyles.customButtonStyleSubmit}
                            />
                        </View>
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: radius.pill,
        backgroundColor: palette.surfaceMuted,
        alignItems: "center",
        justifyContent: "center",
    },
    phaseGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: 14,
    },
    phasePill: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: radius.pill,
        borderWidth: 1.5,
    },
    phaseActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    phaseInactive: {
        backgroundColor: palette.surface,
        borderColor: palette.border,
    },
    phaseText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    lockedSpeciesCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 13,
        paddingVertical: 11,
        borderRadius: radius.md,
        borderWidth: 1.5,
        marginBottom: 12,
    },
    lockedSpeciesTitle: {
        fontSize: 14,
        fontWeight: "800",
    },
    lockedSpeciesSub: {
        fontSize: 11.5,
        color: palette.inkSecondary,
        marginTop: 1,
    },
    segmentRow: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 14,
    },
    segmentPill: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 12,
        borderRadius: radius.md,
        borderWidth: 1.5,
    },
    segmentFemaleActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    segmentMaleActive: {
        backgroundColor: palette.info,
        borderColor: palette.info,
    },
    segmentInactive: {
        backgroundColor: palette.surface,
        borderColor: palette.border,
    },
    segmentText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    criaBox: {
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.border,
        marginBottom: 12,
    },
    criaHeading: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.primaryDark,
        marginBottom: 10,
    },
    desmamaToggle: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: radius.sm,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
    },
    desmamaToggleActive: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primaryBorder,
    },
    desmamaText: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.ink,
    },
    toggleRow: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 6,
    },
    toggleCard: {
        flex: 1,
        backgroundColor: palette.canvas,
        borderWidth: 1.5,
        borderColor: palette.border,
        borderRadius: radius.md,
        padding: 12,
        alignItems: "center",
        gap: 4,
    },
    toggleCardWarning: {
        backgroundColor: palette.warningSoft,
        borderColor: palette.warning,
    },
    toggleCardSuccess: {
        backgroundColor: palette.successSoft,
        borderColor: palette.success,
    },
    toggleTitle: {
        fontSize: 13,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    toggleSub: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkMuted,
    },
    breedsSection: {
        marginTop: -6,
        marginBottom: 12,
    },
    breedsHint: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkMuted,
        marginBottom: 6,
    },
    breedsRow: {
        gap: 6,
        paddingVertical: 2,
    },
    breedChip: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: palette.canvas,
        borderWidth: 1,
        borderColor: palette.borderStrong,
    },
    breedChipActive: {
        backgroundColor: palette.primarySoft,
        borderColor: palette.primary,
    },
    breedChipText: {
        fontSize: 12,
        fontWeight: "600",
        color: palette.inkSecondary,
    },
    breedChipTextActive: {
        color: palette.primaryDark,
        fontWeight: "800",
    },
    emsBox: {
        backgroundColor: palette.primarySoft,
        borderRadius: radius.md,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        marginBottom: 14,
    },
    emsHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 8,
    },
    emsTitle: {
        fontSize: 13,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    emsFedRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: 10,
    },
    emsFedChip: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
    },
    emsFedChipActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    emsFedText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primaryDark,
    },
    photoPickerCard: {
        backgroundColor: palette.canvas,
        borderRadius: radius.md,
        padding: 12,
        borderWidth: 1,
        borderColor: palette.border,
        marginBottom: 14,
        gap: 10,
    },
    photoPlaceholder: {
        alignItems: "center",
        paddingVertical: 10,
        gap: 4,
    },
    photoPlaceholderText: {
        fontSize: 12,
        color: palette.inkSecondary,
        textAlign: "center",
    },
    photoPreviewWrap: {
        alignItems: "center",
        gap: 8,
    },
    photoPreviewImg: {
        width: 120,
        height: 120,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: palette.primaryBorder,
    },
    removePhotoBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },
    removePhotoText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.danger,
    },
    photoBtnRow: {
        flexDirection: "row",
        gap: 8,
    },
    photoActionBtn: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: palette.primary,
        paddingVertical: 9,
        borderRadius: radius.pill,
    },
    photoActionText: {
        fontSize: 12.5,
        fontWeight: "800",
        color: palette.inkInverse,
    },
});
