import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

interface SyncStatusBannerProps {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  requiresReauth?: boolean;
  error?: string;
  onSyncPress?: () => void;
}

/**
 * Barra transparente para o produtor saber se está offline e quantas alterações
 * já estão garantidas no banco SQLite local aguardando sincronização.
 */
export default function SyncStatusBanner({
  isOnline,
  pendingCount,
  isSyncing,
  requiresReauth = false,
  error,
  onSyncPress,
}: SyncStatusBannerProps) {
  if (isOnline && pendingCount === 0 && !requiresReauth && !isSyncing && !error) {
    return null;
  }

  let backgroundColor = "#2E7D32";
  let text = "Sincronizado com o servidor";

  if (error) {
    backgroundColor = '#C62828';
    text = `${pendingCount} alteração(ões) pendente(s). ${error}`;
  } else if (requiresReauth) {
    backgroundColor = "#C62828";
    text = `Sessão expirada (${pendingCount} dado(s) protegido(s) no aparelho). Faça login para enviar.`;
  } else if (!isOnline) {
    backgroundColor = "#EF6C00";
    text =
      pendingCount > 0
        ? `Modo Offline — ${pendingCount} alteração(ões) salva(s) no aparelho`
        : "Modo Offline — alterações serão salvas no aparelho";
  } else if (isSyncing) {
    backgroundColor = "#1565C0";
    text = `Sincronizando ${pendingCount} alteração(ões)...`;
  } else if (pendingCount > 0) {
    backgroundColor = "#6DA34D";
    text = `${pendingCount} alteração(ões) pronta(s) para enviar`;
  }

  return (
    <View style={[styles.banner, { backgroundColor }]}>
      <Text style={styles.text}>{text}</Text>
      {(pendingCount > 0 || error) && !isSyncing && onSyncPress && (
        <TouchableOpacity style={styles.button} onPress={onSyncPress}>
          <Text style={styles.buttonText}>Sincronizar</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  text: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  button: {
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
