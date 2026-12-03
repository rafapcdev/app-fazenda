import { Platform } from "react-native";

export interface CapturedMedia {
  uri: string; // data:image/jpeg;base64,... (para foto ou thumbnail de vídeo)
  base64: string; // base64 puro sem prefixo para APIs multimodais
  mimeType: string;
  mediaType: "image" | "video";
  fileName: string;
  durationSec?: number;
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

/**
 * Redimensiona e comprime imagem no navegador via Canvas (~35–60 KB),
 * mantendo ótima nitidez para visualização e análise multimodal por IA.
 */
function compressImageFileWeb(file: File, maxDim = 640, quality = 0.75): Promise<CapturedMedia> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo de imagem."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || maxDim) * scale));
        const h = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponível no navegador."));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const uri = canvas.toDataURL("image/jpeg", quality);
        resolve({
          uri,
          base64: dataUrlToBase64(uri),
          mimeType: "image/jpeg",
          mediaType: "image",
          fileName: file.name || `animal_${Date.now()}.jpg`,
        });
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Extrai o frame-chave de um vídeo curto no navegador via `<video>` + `<canvas>`
 * para gerar miniatura e imagem analisável pela IA veterinária.
 */
function extractVideoFrameWeb(file: File, maxDim = 640): Promise<CapturedMedia> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onerror = () => {
      cleanup();
      reject(new Error("Não foi possível decodificar o vídeo selecionado."));
    };

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.8, (video.duration || 1) * 0.25);
      } catch {
        // Alguns navegadores não permitem seek imediato; usa frame 0
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth || maxDim;
        const vh = video.videoHeight || maxDim;
        const scale = Math.min(1, maxDim / Math.max(vw, vh));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas indisponível.");
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const uri = canvas.toDataURL("image/jpeg", 0.78);
        const durationSec = Number.isFinite(video.duration)
          ? Number(video.duration.toFixed(1))
          : undefined;
        cleanup();
        resolve({
          uri,
          base64: dataUrlToBase64(uri),
          mimeType: "image/jpeg",
          mediaType: "video",
          fileName: file.name || `video_animal_${Date.now()}.mp4`,
          durationSec,
        });
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.src = url;
  });
}

/**
 * Abre seletor de câmera ou galeria para foto (ou foto + vídeo).
 * Compatível com Web (desktop e mobile Safari/Chrome) e fallback seguro em ambiente nativo.
 */
export async function pickAnimalMedia(options: {
  allowVideo?: boolean;
  videoOnly?: boolean;
  preferCamera?: boolean;
} = {}): Promise<CapturedMedia | null> {
  const { allowVideo = false, videoOnly = false, preferCamera = false } = options;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    return new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = videoOnly
        ? "video/*"
        : allowVideo
          ? "image/*,video/*"
          : "image/*";
      if (preferCamera) {
        input.setAttribute("capture", "environment");
      }

      let settled = false;
      const done = (val: CapturedMedia | null, err?: Error) => {
        if (settled) return;
        settled = true;
        if (input.parentNode) input.parentNode.removeChild(input);
        if (err) reject(err);
        else resolve(val);
      };

      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          done(null);
          return;
        }
        try {
          if (file.type.startsWith("video/")) {
            const media = await extractVideoFrameWeb(file);
            done(media);
          } else {
            const media = await compressImageFileWeb(file);
            done(media);
          }
        } catch (err: any) {
          done(null, err instanceof Error ? err : new Error(String(err)));
        }
      };

      input.oncancel = () => done(null);
      input.style.display = "none";
      document.body.appendChild(input);
      input.click();
    });
  }

  // Ambiente nativo (Android/iOS): usa expo-image-picker com fallback seguro
  let ImagePicker: any = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ImagePicker = require("expo-image-picker");
  } catch {
    ImagePicker = null;
  }

  if (!ImagePicker) {
    throw new Error(
      "Módulo expo-image-picker não disponível neste ambiente."
    );
  }

  const perm = preferCamera
    ? await ImagePicker.requestCameraPermissionsAsync?.()
    : await ImagePicker.requestMediaLibraryPermissionsAsync?.();

  if (perm && perm.status !== "granted") {
    throw new Error(
      preferCamera
        ? "Permissão da câmera negada. Ative o acesso à câmera nas configurações do aparelho."
        : "Permissão da galeria negada. Ative o acesso às fotos/vídeos nas configurações do aparelho."
    );
  }

  const mediaTypes = videoOnly
    ? ["videos"]
    : allowVideo
      ? ["images", "videos"]
      : ["images"];

  const launchOptions = {
    mediaTypes,
    quality: 0.65,
    base64: !videoOnly,
    videoMaxDuration: 20,
    allowsEditing: false,
  };

  const result = preferCamera
    ? await ImagePicker.launchCameraAsync(launchOptions)
    : await ImagePicker.launchImageLibraryAsync(launchOptions);

  if (result?.canceled || !result?.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  const isVideo =
    asset.type === "video" ||
    String(asset.mimeType || "").startsWith("video/");

  return {
    uri: asset.uri,
    base64: asset.base64 || "",
    mimeType: asset.mimeType || (isVideo ? "video/mp4" : "image/jpeg"),
    mediaType: isVideo ? "video" : "image",
    fileName:
      asset.fileName ||
      `${isVideo ? "video" : "animal"}_${Date.now()}.${isVideo ? "mp4" : "jpg"}`,
    durationSec:
      isVideo && typeof asset.duration === "number"
        ? Math.max(1, Math.round(asset.duration / (asset.duration > 1000 ? 1000 : 1)))
        : undefined,
  };
}
