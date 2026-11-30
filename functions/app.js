import { AlertMessage } from "./Alert";
import { Linking, Platform } from "react-native";
import {
    SPECIES_CATALOG,
    CRIADOURO_TIPOS,
    SPECIES_LIST,
    getCriadouroTipoInfo,
    getSpeciesInfo,
    getGestationDays,
    resolveFarmCriadouroInfo,
    getAllowedSpeciesForFarm,
    isSisbovSpecies,
    getFarmPhaseOptions,
} from "../src/domain/species";

export const GESTACAO_BOVINA_DIAS = 285;

export {
    SPECIES_CATALOG,
    CRIADOURO_TIPOS,
    SPECIES_LIST,
    getCriadouroTipoInfo,
    getSpeciesInfo,
    getGestationDays,
    resolveFarmCriadouroInfo,
    getAllowedSpeciesForFarm,
    isSisbovSpecies,
    getFarmPhaseOptions,
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const FIELD_LABELS = {
    nome: "Nome",
    proprietario: "Proprietário",
    endereco: "Endereço",
    email: "E-mail",
    telefone: "Telefone",
    especie: "Espécie",
    sexo: "Sexo",
    brinco: "Brinco / ID",
    raca: "Raça",
    dataNacimento: "Data de Nascimento",
    dataNascimento: "Data de Nascimento",
    peso: "Peso (kg)",
    obs: "Observações",
    cio: "Em Cio",
    dataCio: "Data do Cio",
    prenha: "Prenha",
    dataPrenha: "Data da Prenhez",
    dataInseminacao: "Data da Cobertura / Inseminação",
    dataConfirmacao: "Data de Confirmação",
    dataPrevisaoParto: "Previsão de Parto",
    tipoInseminacao: "Tipo de Reprodução",
    touroUsadoInseminacao: "Reprodutor Utilizado",
    reprodutorUsado: "Reprodutor Utilizado",
    resultado: "Resultado",
};

const RESULTADO_LABELS = {
    pendente: "Pendente",
    positiva: "Positiva (Prenha)",
    negativa: "Negativa",
};

export function formatFieldLabel(key) {
    return FIELD_LABELS[key] || key;
}

export function isValidEmailFormat(email) {
    return typeof email === "string" && EMAIL_REGEX.test(email.trim());
}

export function isEmailValid(email) {
    if (!email || email.trim() === "") {
        AlertMessage("Preencha o campo e-mail");
        return false;
    }

    if (!isValidEmailFormat(email)) {
        AlertMessage("O e-mail informado é inválido");
        return false;
    }

    return true;
}

export function isPasswordValid(password) {
    if (!password || password === "") {
        AlertMessage("Preencha o campo senha");
        return false;
    }

    const passwordLength = password.length;
    if (passwordLength < 6) {
        AlertMessage(
            `A senha deve ter no mínimo 6 caracteres; a informada tem ${passwordLength}`
        );
        return false;
    }

    return true;
}

export function isValidDateObj(value) {
    return value instanceof Date && !Number.isNaN(value.getTime());
}

export function toIsoDate(value) {
    if (!value) return "";
    const parsed = transformToDate(value);
    if (!isValidDateObj(parsed)) return "";
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function transformToDate(date) {
    if (!date || date === "") return null;
    if (date instanceof Date) {
        return Number.isNaN(date.getTime()) ? null : date;
    }

    if (typeof date === "string") {
        const trimmed = date.trim();

        // ISO format: YYYY-MM-DD (or full ISO timestamp)
        const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (isoMatch) {
            const [, year, month, day] = isoMatch;
            const d = new Date(Number(year), Number(month) - 1, Number(day));
            return Number.isNaN(d.getTime()) ? null : d;
        }

        // Legacy pt-BR format: DD/MM/YYYY
        const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (brMatch) {
            const [, day, month, year] = brMatch;
            const d = new Date(Number(year), Number(month) - 1, Number(day));
            return Number.isNaN(d.getTime()) ? null : d;
        }

        const fallback = new Date(trimmed);
        return Number.isNaN(fallback.getTime()) ? null : fallback;
    }

    return null;
}

export function formatDate(date) {
    if (!date) return "";
    const parsed = transformToDate(date);
    if (!isValidDateObj(parsed)) return "";

    const day = String(parsed.getDate()).padStart(2, "0");
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const year = parsed.getFullYear();
    return `${day}/${month}/${year}`;
}

export function formatDisplayValue(key, val) {
    if (typeof val === "boolean") {
        return val ? "Sim" : "Não";
    }
    if (key === "especie") {
        return getSpeciesInfo(val).label;
    }
    if (key === "sexo") {
        return val === "M" ? "Macho" : "Fêmea";
    }
    if (key === "resultado") {
        return RESULTADO_LABELS[val] || String(val);
    }
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val)) {
        return formatDate(val);
    }
    if (key === "peso" && typeof val === "number") {
        return `${val} kg`;
    }
    return String(val);
}

export function checkFormAnimal(animal) {
    if (!animal.nome || animal.nome.trim() === "") {
        AlertMessage("Preencha o nome do animal");
        return false;
    }

    if (animal.peso === undefined || animal.peso === null || String(animal.peso).trim() === "") {
        AlertMessage("Preencha o peso do animal");
        return false;
    }

    const numericWeight = checkNumericValues(String(animal.peso), true);
    if (numericWeight <= 0) {
        AlertMessage("Informe um peso válido maior que zero");
        return false;
    }

    if (!isValidDateObj(transformToDate(animal.dataNacimento))) {
        AlertMessage("Data de nascimento inválida");
        return false;
    }

    if (animal.especie === "outro" && animal.gestacaoDiasCustom) {
        const days = checkNumericValues(String(animal.gestacaoDiasCustom), false);
        if (days <= 0 || days > 700) {
            AlertMessage("Informe um período de gestação válido (entre 1 e 700 dias)");
            return false;
        }
    }

    if (animal.sexo !== "M") {
        if (animal.cio && !isValidDateObj(transformToDate(animal.dataCio))) {
            AlertMessage("Data de cio inválida");
            return false;
        }

        if (animal.prenha && !isValidDateObj(transformToDate(animal.dataPrenha))) {
            AlertMessage("Data de prenhez inválida");
            return false;
        }
    }

    return true;
}

export function checkFormInseminacao(inseminacao) {
    if (!isValidDateObj(transformToDate(inseminacao.dataInseminacao))) {
        AlertMessage("Informe uma data de cobertura/inseminação válida");
        return false;
    }

    if (!inseminacao.tipoInseminacao || inseminacao.tipoInseminacao.trim() === "") {
        AlertMessage("Selecione o tipo de reprodução");
        return false;
    }

    const reprodutor = inseminacao.reprodutorUsado || inseminacao.touroUsadoInseminacao;
    if (!reprodutor || reprodutor.trim() === "") {
        AlertMessage("Informe o reprodutor utilizado");
        return false;
    }

    return true;
}

export function checkFormFarm(farm) {
    if (!farm.nome || farm.nome.trim() === "") {
        AlertMessage("Preencha o campo nome da fazenda");
        return false;
    }

    if (!farm.proprietario || farm.proprietario.trim() === "") {
        AlertMessage("Preencha o campo proprietário");
        return false;
    }

    if (!farm.endereco || farm.endereco.trim() === "") {
        AlertMessage("Preencha o campo endereço");
        return false;
    }

    if (!isEmailValid(farm.email)) {
        return false;
    }

    if (!farm.telefone || farm.telefone.trim() === "") {
        AlertMessage("Preencha o campo telefone");
        return false;
    }

    const phoneNumber = farm.telefone.replace(/\D+/g, "");
    const phoneNumberLength = phoneNumber.length;

    if (phoneNumberLength < 10 || phoneNumberLength > 13) {
        if (phoneNumberLength !== 9) {
            AlertMessage(
                `Telefone inválido, deve conter 9, 10 ou 11 dígitos (com DDD); informado: ${phoneNumberLength}`
            );
            return false;
        }
    }

    return true;
}

export function parseAnimalToSubmit(animal) {
    const sexo = animal.sexo === "M" ? "M" : "F";
    const isFemale = sexo === "F";
    const especie = animal.especie && SPECIES_CATALOG[animal.especie] ? animal.especie : "bovino";
    const customDays =
        especie === "outro" && animal.gestacaoDiasCustom
            ? checkNumericValues(String(animal.gestacaoDiasCustom), false)
            : null;

    const pesoNum = checkNumericValues(String(animal.peso), true);
    const existingPesagens = Array.isArray(animal.pesagens) ? animal.pesagens : [];
    const pesagens =
        existingPesagens.length > 0
            ? existingPesagens
            : pesoNum > 0
              ? [{ id: "init", data: toIsoDate(new Date()), pesoKg: pesoNum }]
              : [];

    const pesoNascNum = animal.pesoNascimento
        ? checkNumericValues(String(animal.pesoNascimento), true)
        : 0;
    const pesoDesmamaNum = animal.pesoDesmama
        ? checkNumericValues(String(animal.pesoDesmama), true)
        : 0;

    return {
        ...animal,
        especie,
        sexo,
        fase: animal.fase || "cria",
        pasto: (animal.pasto || "Pasto Geral").trim() || "Pasto Geral",
        sisbov: (animal.sisbov || "").trim(),
        brinco: (animal.brinco || "").trim(),
        raca: (animal.raca || "").trim(),
        codigoEms: (animal.codigoEms || "").trim(),
        federacaoEms: (animal.federacaoEms || "fife").trim(),
        fotoUri: animal.fotoUri || "",
        historicoDoencas: Array.isArray(animal.historicoDoencas) ? animal.historicoDoencas : [],
        historicoMedicamentos: Array.isArray(animal.historicoMedicamentos)
            ? animal.historicoMedicamentos
            : [],
        historicoAnalisesIa: Array.isArray(animal.historicoAnalisesIa)
            ? animal.historicoAnalisesIa
            : [],
        nome: animal.nome.trim(),
        obs: (animal.obs || "").trim(),
        peso: pesoNum,
        pesoNascimento: pesoNascNum > 0 ? pesoNascNum : null,
        pesoDesmama: pesoDesmamaNum > 0 ? pesoDesmamaNum : null,
        desmamado: Boolean(animal.desmamado || pesoDesmamaNum > 0),
        pesagens,
        gestacaoDiasCustom: customDays && customDays > 0 ? customDays : null,
        dataNacimento: toIsoDate(animal.dataNacimento),
        cio: isFemale ? Boolean(animal.cio) : false,
        dataCio: isFemale && animal.cio ? toIsoDate(animal.dataCio) : "",
        prenha: isFemale ? Boolean(animal.prenha) : false,
        dataPrenha: isFemale && animal.prenha ? toIsoDate(animal.dataPrenha) : "",
        inseminacao: Array.isArray(animal.inseminacao) ? animal.inseminacao : [],
    };
}

export function checkNumericValues(data, float = true) {
    if (typeof data === "number") {
        return Number.isNaN(data) ? 0 : data;
    }
    const normalized = String(data || "").replace(",", ".");
    const match = normalized.match(/[0-9]+(\.[0-9]+)?/);
    if (!match) return 0;

    const num = float ? parseFloat(match[0]) : parseInt(match[0], 10);
    return Number.isNaN(num) ? 0 : num;
}

export function calculateReproductiveMetrics(animals = []) {
    const total = animals.length;
    if (total === 0) {
        return {
            total: 0,
            totalFemeas: 0,
            totalMachos: 0,
            porEspecie: {},
            mediaPeso: 0,
            inseminacao: 0,
            prenha: 0,
            cio: 0,
            taxaServico: 0,
            taxaDeteccaoCio: 0,
            taxaConcepcao: 0,
            taxaPrenhez: 0,
        };
    }

    const femeas = animals.filter((a) => a.sexo !== "M");
    const totalFemeas = femeas.length;
    const totalMachos = total - totalFemeas;

    const porEspecie = animals.reduce((acc, cur) => {
        const sp = getSpeciesInfo(cur.especie).label;
        acc[sp] = (acc[sp] || 0) + 1;
        return acc;
    }, {});

    const somaPeso = animals.reduce((acc, cur) => acc + checkNumericValues(cur.peso, true), 0);
    const mediaPeso = somaPeso / total;

    const inseminacao = femeas.reduce(
        (acc, cur) =>
            Array.isArray(cur.inseminacao) && cur.inseminacao.length > 0 ? acc + 1 : acc,
        0
    );
    const prenha = femeas.reduce((acc, cur) => (cur.prenha ? acc + 1 : acc), 0);
    const cio = femeas.reduce((acc, cur) => (cur.cio ? acc + 1 : acc), 0);

    return {
        total,
        totalFemeas,
        totalMachos,
        porEspecie,
        mediaPeso,
        inseminacao,
        prenha,
        cio,
        taxaServico: totalFemeas > 0 ? (inseminacao / totalFemeas) * 100 : 0,
        taxaDeteccaoCio: totalFemeas > 0 ? (cio / totalFemeas) * 100 : 0,
        taxaConcepcao: inseminacao > 0 ? (prenha / inseminacao) * 100 : 0,
        taxaPrenhez: totalFemeas > 0 ? (prenha / totalFemeas) * 100 : 0,
    };
}

export const openWhatsApp = (phoneNumber) => {
    const formattedNumber = String(phoneNumber || "").replace(/[^\d]/g, "");
    if (!formattedNumber) {
        AlertMessage("Telefone inválido para WhatsApp");
        return;
    }

    const withCountryCode = formattedNumber.startsWith("55")
        ? `+${formattedNumber}`
        : `+55${formattedNumber}`;

    const url = `whatsapp://send?phone=${withCountryCode}`;

    Linking.openURL(url).catch(() => {
        Linking.openURL(
            Platform.OS === "android"
                ? "https://play.google.com/store/apps/details?id=com.whatsapp"
                : "https://apps.apple.com/br/app/whatsapp-messenger/id310633997"
        );
    });
};

export const sendEmail = (to) => {
    if (!to) {
        AlertMessage("E-mail não informado");
        return;
    }
    const subject = "Contato via FarmCare";
    const body = "";
    const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    Linking.openURL(url).catch(() => {
        AlertMessage("Não foi possível abrir o cliente de e-mail.");
    });
};

/**
 * Calcula previsão de parto conforme a espécie do animal (ou número explícito de dias).
 * Ex.: bovino=285d, bubalino=310d, equino=340d, suino=114d, ovino=150d, caprino=150d.
 */
export function getBirthEstimate(
    date,
    asString = false,
    speciesOrDays = "bovino",
    customDays = null
) {
    const parsed = transformToDate(date);
    if (!isValidDateObj(parsed)) {
        return asString ? "" : null;
    }

    const gestationDays =
        typeof speciesOrDays === "number"
            ? speciesOrDays
            : getGestationDays(speciesOrDays, customDays);

    const futureDate = new Date(parsed.getTime());
    futureDate.setDate(futureDate.getDate() + gestationDays);
    return asString ? formatDate(futureDate) : futureDate;
}
