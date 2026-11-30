import {
  buildFacebookOAuthUrl,
  buildGoogleOAuthUrl,
  generateRandomState,
  mapOAuthErrorMessage,
  parseOAuthCallbackUrl,
  validateOAuthCallback,
} from "../src/auth/oauth2";

describe("OAuth 2.0 — Google e Facebook (src/auth/oauth2.ts)", () => {
  it("gera state aleatório seguro com o tamanho solicitado", () => {
    const s1 = generateRandomState(24);
    const s2 = generateRandomState(24);
    expect(s1).toHaveLength(24);
    expect(s2).toHaveLength(24);
    expect(s1).not.toBe(s2);
  });

  it("monta URLs oficiais OAuth 2.0 para Google (OIDC + nonce) e Facebook", () => {
    const gUrl = buildGoogleOAuthUrl({
      clientId: "google-client-123",
      redirectUri: "farmcare://auth/callback",
      state: "st-google-1",
      nonce: "nc-google-1",
    });
    expect(gUrl).toContain("https://accounts.google.com/o/oauth2/v2/auth?");
    expect(gUrl).toContain("client_id=google-client-123");
    expect(gUrl).toContain("state=st-google-1");
    expect(gUrl).toContain("nonce=nc-google-1");

    const fbUrl = buildFacebookOAuthUrl({
      appId: "fb-app-999",
      redirectUri: "farmcare://auth/callback",
      state: "st-fb-1",
    });
    expect(fbUrl).toContain("https://www.facebook.com/v19.0/dialog/oauth?");
    expect(fbUrl).toContain("client_id=fb-app-999");
    expect(fbUrl).toContain("state=st-fb-1");
  });

  it("extrai tokens do fragmento (#) e valida state anti-CSRF com sucesso", () => {
    const callback =
      "farmcare://auth/callback#id_token=jwt.google.token&access_token=ya29.abc&state=secret123";

    const parsed = parseOAuthCallbackUrl(callback);
    expect(parsed.idToken).toBe("jwt.google.token");
    expect(parsed.accessToken).toBe("ya29.abc");
    expect(parsed.state).toBe("secret123");

    const okGoogle = validateOAuthCallback(callback, "secret123", "google");
    expect(okGoogle.ok).toBe(true);

    const okFb = validateOAuthCallback(
      "farmcare://auth/callback#access_token=EAAfbToken&state=fbState",
      "fbState",
      "facebook"
    );
    expect(okFb.ok).toBe(true);
  });

  it("bloqueia callback com state divergente (proteção anti-CSRF) ou erro do provedor", () => {
    const csrfAttempt = validateOAuthCallback(
      "farmcare://auth/callback#id_token=fake&state=wrong_state",
      "expected_state",
      "google"
    );
    expect(csrfAttempt.ok).toBe(false);
    if (!csrfAttempt.ok) {
      expect(csrfAttempt.error).toContain("state inválido");
    }

    const denied = validateOAuthCallback(
      "farmcare://auth/callback?error=access_denied&error_description=User+cancelled",
      "expected_state",
      "facebook"
    );
    expect(denied.ok).toBe(false);
  });

  it("traduz códigos de erro OAuth2/Firebase para mensagens claras em português", () => {
    expect(
      mapOAuthErrorMessage({ code: "auth/account-exists-with-different-credential" })
    ).toContain("já está cadastrado com outro método");

    expect(mapOAuthErrorMessage({ code: "auth/popup-closed-by-user" })).toBe("CANCELLED");
    expect(mapOAuthErrorMessage({ code: "auth/unauthorized-domain" })).toContain(
      "Domínio não autorizado"
    );
  });
});
