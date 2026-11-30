import { OfflineRepository } from "./outboxRepository";
import { OutboxMutation } from "./types";

export interface FirestoreSyncTransport {
  pushMutation(userId: string, mutation: OutboxMutation): Promise<void>;
  pullChanges(
    userId: string,
    sinceIso: string | null
  ): Promise<{
    farms: Array<Record<string, unknown>>;
    animals: Array<Record<string, unknown>>;
    inseminations: Array<Record<string, unknown>>;
  }>;
}

export interface SyncResult {
  status: "synced" | "offline" | "error";
  pushedCount: number;
  remainingPendingCount: number;
  message?: string;
}

/**
 * Motor de sincronização Offline-First: SQLite Local (WAL + Outbox) <-> Firebase Firestore.
 *
 * Garantias de Zero Perda de Dados:
 * 1) Toda escrita acontece primeiro no SQLite local (mesmo sem internet).
 * 2) Só remove item da `sync_outbox` após confirmação explícita de gravação no Firestore.
 * 3) Se cair a internet no meio, retoma exatamente de onde parou sem duplicar (`setDoc merge` + `lastMutationId`).
 * 4) Pull do Firestore NUNCA sobrescreve registros que têm alteração local pendente.
 * 5) `canSafelySignOut` alerta/impede saída enquanto existirem dados locais não enviados.
 */
export class FirestoreSyncEngine {
  private isRunning = false;

  constructor(
    private readonly repo: OfflineRepository,
    private readonly transport: FirestoreSyncTransport
  ) {}

  async canSafelySignOut(userId: string): Promise<{ allowed: boolean; pendingCount: number }> {
    const pendingCount = await this.repo.countPendingMutations(userId);
    return { allowed: pendingCount === 0, pendingCount };
  }

  async syncNow(userId: string): Promise<SyncResult> {
    if (this.isRunning) {
      const pending = await this.repo.countPendingMutations(userId);
      return { status: "synced", pushedCount: 0, remainingPendingCount: pending };
    }

    this.isRunning = true;
    let pushedCount = 0;

    try {
      // 1. PUSH FIFO: envia cada alteração salva offline para o Firestore
      while (true) {
        const batch = await this.repo.listPendingMutations(userId, 50);
        if (batch.length === 0) break;

        let networkInterrupted = false;

        for (const mutation of batch) {
          try {
            await this.transport.pushMutation(userId, mutation);
            await this.repo.markMutationsAccepted([mutation.mutationId]);
            pushedCount += 1;
          } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            await this.repo.recordMutationFailure(mutation.mutationId, msg);
            networkInterrupted = true;
            break;
          }
        }

        if (networkInterrupted) {
          const remaining = await this.repo.countPendingMutations(userId);
          return {
            status: "offline",
            pushedCount,
            remainingPendingCount: remaining,
            message:
              "Sem conexão com o Firebase. Todos os seus dados continuam salvos com segurança no aparelho.",
          };
        }
      }

      // 2. PULL incremental: traz alterações da nuvem sem sobrescrever pendências locais
      const cursor = await this.repo.getSyncCursor(userId);
      const nextCursor = new Date().toISOString();
      const changes = await this.transport.pullChanges(userId, cursor);
      await this.repo.applyRemoteChanges(changes);
      await this.repo.setSyncCursor(userId, nextCursor);

      const remaining = await this.repo.countPendingMutations(userId);
      return {
        status: "synced",
        pushedCount,
        remainingPendingCount: remaining,
      };
    } catch (error) {
      const remaining = await this.repo.countPendingMutations(userId);
      return {
        status: "error",
        pushedCount,
        remainingPendingCount: remaining,
        message: error instanceof Error ? error.message : "Erro ao sincronizar com o Firebase",
      };
    } finally {
      this.isRunning = false;
    }
  }
}
