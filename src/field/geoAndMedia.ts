import { Platform } from "react-native";

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  capturedAt: string;
}

export interface MediaAttachment {
  uri: string;
  kind: "photo" | "audio";
  capturedAt: string;
}

/**
 * Captura localização GPS georreferenciada compatível com Android, iOS e Web.
 * Usa `expo-location` se instalado; faz fallback gracioso para geolocation API.
 */
export async function captureGeoLocation(): Promise<{
  ok: boolean;
  coords: GeoPoint | null;
  message?: string;
}> {
  const now = new Date().toISOString();

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Location = require("expo-location");
    if (Location?.requestForegroundPermissionsAsync) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        return {
          ok: false,
          coords: null,
          message: "Permissão de localização negada. Ative o GPS nas configurações do aparelho.",
        };
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy?.Balanced ?? 3,
      });
      return {
        ok: true,
        coords: {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
          capturedAt: now,
        },
      };
    }
  } catch {
    // Fallback abaixo
  }

  if (typeof navigator !== "undefined" && navigator.geolocation) {
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            ok: true,
            coords: {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
              accuracy: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null,
              capturedAt: now,
            },
          }),
        () =>
          resolve({
            ok: false,
            coords: null,
            message: "GPS indisponível no momento. Você pode salvar sem coordenadas.",
          }),
        { timeout: 6000 }
      );
    });
  }

  return {
    ok: false,
    coords: null,
    message: "Instale `expo-location` (npx expo install expo-location) para captura GPS nativa.",
  };
}

/**
 * Captura foto de campo (câmera ou galeria) compatível com Android e iOS via `expo-image-picker`.
 */
export async function captureFieldPhoto(source: "camera" | "library" = "camera"): Promise<{
  ok: boolean;
  attachment: MediaAttachment | null;
  message?: string;
}> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ImagePicker = require("expo-image-picker");
    if (!ImagePicker) {
      return {
        ok: false,
        attachment: null,
        message: "Instale `expo-image-picker` para anexar fotos nativas.",
      };
    }

    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (perm.status !== "granted") {
      return {
        ok: false,
        attachment: null,
        message: "Permissão de câmera/galeria não concedida.",
      };
    }

    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, allowsEditing: false });

    if (result.canceled || !result.assets?.[0]?.uri) {
      return { ok: false, attachment: null };
    }

    return {
      ok: true,
      attachment: {
        uri: result.assets[0].uri,
        kind: "photo",
        capturedAt: new Date().toISOString(),
      },
    };
  } catch {
    return {
      ok: false,
      attachment: null,
      message:
        Platform.OS === "web"
          ? "Captura de câmera nativa disponível no app Android/iOS."
          : "Instale `expo-image-picker` (npx expo install expo-image-picker) para anexar fotos.",
    };
  }
}

/**
 * Controlador de gravação de áudio para observações de campo (Android & iOS via `expo-av`).
 */
export async function startAudioNoteRecording(): Promise<{
  ok: boolean;
  stop?: () => Promise<MediaAttachment | null>;
  message?: string;
}> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Audio } = require("expo-av");
    if (!Audio?.Recording) {
      return {
        ok: false,
        message: "Instale `expo-av` (npx expo install expo-av) para gravar áudio nativo.",
      };
    }

    const perm = await Audio.requestPermissionsAsync();
    if (perm.status !== "granted") {
      return { ok: false, message: "Permissão de microfone negada." };
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });

    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY
    );

    return {
      ok: true,
      stop: async () => {
        await recording.stopAndUnloadAsync();
        const uri = recording.getURI();
        if (!uri) return null;
        return {
          uri,
          kind: "audio",
          capturedAt: new Date().toISOString(),
        };
      },
    };
  } catch {
    return {
      ok: false,
      message: "Instale `expo-av` (npx expo install expo-av) para gravar notas de áudio nativas.",
    };
  }
}

export function formatGeoCoords(coords?: GeoPoint | null): string {
  if (!coords || typeof coords.lat !== "number" || typeof coords.lng !== "number") {
    return "";
  }
  return `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
}
