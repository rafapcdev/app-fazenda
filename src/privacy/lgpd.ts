import AsyncStorage from "@react-native-async-storage/async-storage";

export const PRIVACY_POLICY_VERSION = "1.0.0";
export const RETENTION_DAYS_SOFT_DELETE = 90;
export const RETENTION_YEARS_REGULATORY = 5;

export function getDpoContact() {
  return {
    name: process.env.EXPO_PUBLIC_DPO_NAME || "Encarregado de Dados (DPO) — FarmCare",
    email: process.env.EXPO_PUBLIC_DPO_EMAIL || "privacidade@farmcare.com.br",
    responseSlaDays: 15,
  };
}

export interface ConsentMetadata {
  privacyPolicyVersion: string;
  consentAcceptedAt: string;
  thirdPartyNoticeAccepted: boolean;
}

export function buildConsentMetadata(now = new Date()): ConsentMetadata {
  return {
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    consentAcceptedAt: now.toISOString(),
    thirdPartyNoticeAccepted: true,
  };
}

export interface PrivacyPolicySection {
  id: string;
  title: string;
  body: string;
}

export const PRIVACY_POLICY_SECTIONS: PrivacyPolicySection[] = [
  {
    id: "dados-coletados",
    title: "1. Dados Pessoais Coletados (Art. 6º e Art. 9º)",
    body: "Coletamos apenas os dados necessários para autenticação e gestão agropecuária: nome, e-mail e identificador único da conta (incluindo login via Google ou Facebook), dados da propriedade (nome, proprietário, endereço, telefone e e-mail), além de coordenadas GPS, fotos e áudios quando você aciona explicitamente esses recursos em campo.",
  },
  {
    id: "bases-legais",
    title: "2. Finalidade e Bases Legais (Art. 7º)",
    body: "Tratamos seus dados com fundamento na execução de contrato (prestação das funcionalidades do FarmCare), no cumprimento de obrigação legal/regulatória (como emissão de Anexos SISBOV) e no seu consentimento específico para captura de localização GPS, câmera, microfone e comunicações opcionais.",
  },
  {
    id: "terceiros-midia",
    title: "3. Dados de Terceiros e Mídia de Campo",
    body: "Ao cadastrar dados de proprietários, veterinários ou funcionários terceiros, você declara ter autorização para o registro. Nas observações com foto ou áudio no curral/pasto, evite registrar rostos ou vozes de terceiros sem consentimento.",
  },
  {
    id: "transferencia-internacional",
    title: "4. Operadores e Transferência Internacional (Art. 33 e Art. 39)",
    body: "Utilizamos a infraestrutura Google Firebase (Google LLC) para autenticação e armazenamento em nuvem, além de Google e Meta Platforms quando você opta pelo login OAuth 2.0. Esses operadores podem processar dados fora do Brasil sob cláusulas-padrão contratuais e padrões internacionais de segurança (ISO 27001 / SOC 2). Não vendemos seus dados nem exibimos anúncios baseados em rastreamento.",
  },
  {
    id: "retencao-expurgo",
    title: "5. Retenção e Expurgo de Dados (Art. 15 e Art. 16)",
    body: `Mantemos seus dados enquanto sua conta estiver ativa. Registros removidos logicamente (lixeira/soft delete) são marcados para expurgo definitivo em até ${RETENTION_DAYS_SOFT_DELETE} dias, ressalvados documentos que precisem ser mantidos por até ${RETENTION_YEARS_REGULATORY} anos para cumprimento de obrigações fiscais ou sanitárias (SISBOV).`,
  },
  {
    id: "direitos-titular",
    title: "6. Seus Direitos como Titular (Art. 18)",
    body: "Você pode, a qualquer momento diretamente nesta tela: (a) confirmar e acessar todos os seus dados; (b) corrigir dados incompletos ou desatualizados; (c) exportar todos os seus dados pessoais em formato JSON (portabilidade); (d) revogar permissões de GPS/câmera/microfone nas configurações do aparelho; e (e) solicitar a exclusão definitiva da sua conta e de todos os dados vinculados.",
  },
  {
    id: "dpo",
    title: "7. Encarregado pelo Tratamento de Dados — DPO (Art. 41)",
    body: `Dúvidas, solicitações ou comunicações relacionadas à privacidade podem ser enviadas ao Encarregado (DPO) pelo e-mail ${getDpoContact().email}, com prazo de resposta de até ${getDpoContact().responseSlaDays} dias (Art. 19 da LGPD).`,
  },
];

/**
 * Monta pacote completo em JSON estruturado para Portabilidade de Dados Pessoais (Art. 18, II e V).
 */
export function buildUserPortabilityExportJson(params: {
  user: { uid: string; email?: string | null; displayName?: string | null };
  firestoreUserData: Record<string, unknown> | null;
  exportedAt?: Date;
}): string {
  const exportedAt = (params.exportedAt || new Date()).toISOString();
  const payload = {
    schema: "farmcare.lgpd.portability.v1",
    exportedAt,
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    dpoContact: getDpoContact().email,
    titular: {
      uid: params.user.uid,
      nome: params.user.displayName || (params.firestoreUserData?.nome as string) || "",
      email: params.user.email || (params.firestoreUserData?.email as string) || "",
      consentAcceptedAt: params.firestoreUserData?.consentAcceptedAt || null,
      privacyPolicyVersionAceita:
        params.firestoreUserData?.privacyPolicyVersion || PRIVACY_POLICY_VERSION,
    },
    dadosOperacionais: {
      fazendas: params.firestoreUserData?.fazendas || [],
      animais: params.firestoreUserData?.animais || [],
    },
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Limpa integralmente os dados armazenados localmente no aparelho (AsyncStorage + SQLite offline)
 * durante o fluxo de Exclusão Definitiva de Conta (Art. 18, VI — Direito ao Esquecimento).
 */
export async function purgeLocalDeviceData(): Promise<{ clearedAsyncStorage: boolean; clearedSqlite: boolean }> {
  let clearedAsyncStorage = false;
  let clearedSqlite = false;

  try {
    const keys = await AsyncStorage.getAllKeys();
    if (keys.length > 0) {
      await AsyncStorage.multiRemove(keys);
    }
    clearedAsyncStorage = true;
  } catch {
    clearedAsyncStorage = false;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require("expo-sqlite");
    if (SQLite?.deleteDatabaseAsync) {
      await SQLite.deleteDatabaseAsync("farmcare_offline.db");
      clearedSqlite = true;
    }
  } catch {
    // expo-sqlite pode não estar instalado no ambiente atual
    clearedSqlite = false;
  }

  return { clearedAsyncStorage, clearedSqlite };
}
