export type OAuthProviderName = "google" | "facebook";

export interface OAuthConfig {
  googleWebClientId: string;
  googleAndroidClientId: string;
  googleIosClientId: string;
  facebookAppId: string;
}

export interface OAuthCallbackTokens {
  idToken: string | null;
  accessToken: string | null;
  state: string | null;
  error: string | null;
  errorDescription: string | null;
}

export function getOAuthConfig(): OAuthConfig {
  return {
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "",
    googleAndroidClientId:
      process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
      "",
    googleIosClientId:
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
      "",
    facebookAppId: process.env.EXPO_PUBLIC_FACEBOOK_APP_ID || "",
  };
}

export function generateRandomState(length = 24): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  const gCrypto = globalThis.crypto as
    | { getRandomValues?: (arr: Uint8Array) => Uint8Array }
    | undefined;

  if (gCrypto && typeof gCrypto.getRandomValues === "function") {
    const bytes = new Uint8Array(length);
    gCrypto.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      result += chars[bytes[i] % chars.length];
    }
    return result;
  }

  for (let i = 0; i < length; i += 1) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

/**
 * Monta URL de autorização OAuth 2.0 do Google (OpenID Connect com state + nonce).
 */
export function buildGoogleOAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: "id_token token",
    scope: "openid email profile",
    prompt: "select_account",
    state: params.state,
    nonce: params.nonce,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
}

/**
 * Monta URL de autorização OAuth 2.0 do Facebook (Graph API v19 com state anti-CSRF).
 */
export function buildFacebookOAuthUrl(params: {
  appId: string;
  redirectUri: string;
  state: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.appId,
    redirect_uri: params.redirectUri,
    response_type: "token",
    scope: "public_profile,email",
    state: params.state,
  });
  return `https://www.facebook.com/v19.0/dialog/oauth?${query.toString()}`;
}

/**
 * Extrai tokens e estado de uma URL de callback OAuth 2.0 (suporta fragment `#` e query `?`).
 */
export function parseOAuthCallbackUrl(callbackUrl: string): OAuthCallbackTokens {
  const raw = String(callbackUrl || "");
  const queryPart = raw.includes("?") ? raw.split("?")[1].split("#")[0] : "";
  const hashPart = raw.includes("#") ? raw.split("#")[1] : "";

  const queryParams = new URLSearchParams(queryPart);
  const hashParams = new URLSearchParams(hashPart);

  const get = (key: string) => hashParams.get(key) || queryParams.get(key) || null;

  return {
    idToken: get("id_token"),
    accessToken: get("access_token"),
    state: get("state"),
    error: get("error"),
    errorDescription: get("error_description"),
  };
}

/**
 * Valida proteção anti-CSRF (`state`) e garante que houve token válido no retorno OAuth 2.0.
 */
export function validateOAuthCallback(
  callbackUrl: string,
  expectedState: string,
  provider: OAuthProviderName
): { ok: true; tokens: OAuthCallbackTokens } | { ok: false; error: string } {
  const tokens = parseOAuthCallbackUrl(callbackUrl);

  if (tokens.error) {
    return {
      ok: false,
      error: tokens.errorDescription || `Autenticação cancelada ou recusada (${tokens.error}).`,
    };
  }

  if (!tokens.state || tokens.state !== expectedState) {
    return {
      ok: false,
      error: "Falha de segurança OAuth2 (state inválido). Tente novamente.",
    };
  }

  if (provider === "google" && !tokens.idToken && !tokens.accessToken) {
    return { ok: false, error: "Google não retornou token de autenticação." };
  }

  if (provider === "facebook" && !tokens.accessToken) {
    return { ok: false, error: "Facebook não retornou access_token." };
  }

  return { ok: true, tokens };
}

/**
 * Mapeia códigos de erro OAuth2 / Firebase Auth para mensagens amigáveis em português.
 */
export function mapOAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  const msg = (error as { message?: string })?.message || "Erro ao autenticar com conta social.";

  switch (code) {
    case "auth/account-exists-with-different-credential":
      return "Este e-mail já está cadastrado com outro método de login (ex: e-mail/senha ou outro provedor). Entre pelo método original.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "CANCELLED";
    case "auth/popup-blocked":
      return "O navegador bloqueou a janela de login. Permita pop-ups para localhost ou tente novamente.";
    case "auth/unauthorized-domain":
      return "Domínio não autorizado no Firebase Auth. Adicione localhost em Authentication > Settings > Authorized domains.";
    case "auth/operation-not-allowed":
      return "Provedor desabilitado no Firebase Console. Ative Google/Facebook em Authentication > Sign-in method.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou senha incorretos. Verifique seus dados ou clique em 'Esqueceu a senha?'.";
    case "auth/email-already-in-use":
      return "Este e-mail já possui uma conta cadastrada. Faça login ou recupere a senha.";
    case "auth/too-many-requests":
      return "Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.";
    case "auth/network-request-failed":
      return "Sem conexão com a internet no momento. Verifique sua rede e tente novamente.";
    default:
      return msg;
  }
}
