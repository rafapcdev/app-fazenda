export interface ParsedTagReading {
  raw: string;
  normalized: string;
  format: "ISO_11784_RFID" | "SISBOV_15" | "VISUAL_BRINCO" | "UNKNOWN";
  countryCode: string | null;
  animalCode: string;
}

export interface ParsedScaleReading {
  raw: string;
  weightKg: number | null;
  stable: boolean;
  unit: "kg" | "lb";
}

export interface BleDeviceDescriptor {
  id: string;
  name: string;
  kind: "rfid" | "scale" | "ear_tag_reader";
  rssi?: number;
}

/**
 * UUIDs GATT padrão utilizados por balanças eletrônicas (Weight Scale 0x181D)
 * e leitores RFID/seriais Bluetooth Low Energy (HM-10 / Nordic UART).
 */
export const FIELD_BLE_UUIDS = {
  WEIGHT_SCALE_SERVICE: "0000181d-0000-1000-8000-00805f9b34fb",
  WEIGHT_MEASUREMENT_CHAR: "00002a9d-0000-1000-8000-00805f9b34fb",
  SERIAL_HM10_SERVICE: "0000ffe0-0000-1000-8000-00805f9b34fb",
  SERIAL_HM10_CHAR: "0000ffe1-0000-1000-8000-00805f9b34fb",
  NORDIC_UART_SERVICE: "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
  NORDIC_UART_TX_CHAR: "6e400003-b5a3-f393-e0a9-e50e24dcca9e",
} as const;

/**
 * Interpreta leituras vindas de bastões RFID (Allflex, Tru-Test, AnimallTAG, Gallagher)
 * ou leitores de código de barras/brinco visual (Bluetooth HID ou BLE).
 */
export function parseRfidTag(rawInput: string): ParsedTagReading {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return {
      raw: "",
      normalized: "",
      format: "UNKNOWN",
      countryCode: null,
      animalCode: "",
    };
  }

  // Remove espaços, hífens e prefixos comuns de leitores seriais (ex: "982 000401234567" ou "RFID:076000012345678")
  const cleanedPrefix = raw.replace(/^(RFID|EID|TAG|SISBOV)\s*[:=#-]?\s*/i, "").trim();
  const digitsOnly = cleanedPrefix.replace(/\D+/g, "");

  // Padrão ISO 11784/11785 (15 dígitos: 3 dígitos país/fabricante + 12 dígitos identificação)
  if (digitsOnly.length === 15) {
    const countryCode = digitsOnly.slice(0, 3);
    const isSisbovBr = countryCode === "105" || countryCode === "076";
    return {
      raw,
      normalized: digitsOnly,
      format: isSisbovBr ? "SISBOV_15" : "ISO_11784_RFID",
      countryCode,
      animalCode: digitsOnly.slice(3),
    };
  }

  // Padrão com separador explícito de 3 + 12 dígitos (ex: "982_000123456789")
  const isoSplit = cleanedPrefix.match(/^(\d{3})[\s._-](\d{12})$/);
  if (isoSplit) {
    const full = `${isoSplit[1]}${isoSplit[2]}`;
    return {
      raw,
      normalized: full,
      format: "ISO_11784_RFID",
      countryCode: isoSplit[1],
      animalCode: isoSplit[2],
    };
  }

  // Código visual de brinco / barcode alfanumérico (ex: "BR-001", "A124")
  const visual = cleanedPrefix.replace(/^#/, "").trim().toUpperCase();
  return {
    raw,
    normalized: visual,
    format: visual.length > 0 ? "VISUAL_BRINCO" : "UNKNOWN",
    countryCode: null,
    animalCode: visual,
  };
}

/**
 * Interpreta frames seriais/BLE das principais balanças pecuárias eletrônicas:
 * - Toledo / Coimma / Beckhäuser: "ST,GS,+00485.5kg", "US,NT,+00320.0kg"
 * - Tru-Test / Gallagher: "W:485.5", "ST 485.5 kg"
 * - Entrada direta HID: "485,5" ou "485.5 kg"
 */
export function parseElectronicScalePayload(rawInput: string): ParsedScaleReading {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return { raw: "", weightKg: null, stable: false, unit: "kg" };
  }

  const upper = raw.toUpperCase();
  const isUnstable =
    upper.startsWith("US") || upper.includes("UNSTABLE") || upper.includes("INST");
  const isExplicitStable =
    upper.startsWith("ST") || upper.includes("STABLE") || upper.includes("OK");
  const unit: "kg" | "lb" = upper.includes("LB") ? "lb" : "kg";

  const normalizedNumber = raw.replace(",", ".");
  const match = normalizedNumber.match(/[+-]?\d+(\.\d+)?/);
  if (!match) {
    return { raw, weightKg: null, stable: false, unit };
  }

  const parsedValue = parseFloat(match[0]);
  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    return { raw, weightKg: null, stable: false, unit };
  }

  const weightKg = unit === "lb" ? Number((parsedValue * 0.453592).toFixed(2)) : parsedValue;

  return {
    raw,
    weightKg,
    stable: isExplicitStable || !isUnstable,
    unit,
  };
}

/**
 * Localiza um animal no plantel a partir de qualquer tag lida (SISBOV, RFID 15 dígitos ou Brinco).
 */
export function matchAnimalByTag<T extends { sisbov?: string | null; brinco?: string | null; nome?: string }>(
  animals: T[],
  rawTag: string
): { reading: ParsedTagReading; animal: T | null } {
  const reading = parseRfidTag(rawTag);
  if (!reading.normalized) {
    return { reading, animal: null };
  }

  const target = reading.normalized.toUpperCase();
  const targetDigits = target.replace(/\D+/g, "");

  const found =
    animals.find((a) => {
      const sisbov = String(a.sisbov || "").replace(/\D+/g, "");
      const brinco = String(a.brinco || "").trim().toUpperCase();
      if (sisbov && targetDigits && (sisbov === targetDigits || sisbov.endsWith(reading.animalCode))) {
        return true;
      }
      if (brinco && (brinco === target || brinco === reading.animalCode)) {
        return true;
      }
      return false;
    }) || null;

  return { reading, animal: found };
}

/**
 * Verifica se o módulo nativo `react-native-ble-plx` está presente no Dev Build.
 * Caso contrário, o app opera perfeitamente em modo Bluetooth HID (Keyboard Wedge) + Simulador.
 */
export function isNativeBleAvailable(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ble = require("react-native-ble-plx");
    return Boolean(ble?.BleManager);
  } catch {
    return false;
  }
}
