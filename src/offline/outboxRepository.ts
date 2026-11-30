import { AnimalSex, SpeciesId } from "../domain/species";
import {
  EntityType,
  LocalAnimal,
  LocalFarm,
  LocalInsemination,
  MutationOperation,
  OutboxMutation,
  SqlExecutor,
} from "./types";

function generateUuidV4(): string {
  const gCrypto = globalThis.crypto as { randomUUID?: () => string; getRandomValues?: (arr: Uint8Array) => Uint8Array } | undefined;
  if (gCrypto && typeof gCrypto.randomUUID === "function") {
    return gCrypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (gCrypto && typeof gCrypto.getRandomValues === "function") {
    gCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

export class OfflineRepository {
  constructor(private readonly db: SqlExecutor) {}

  private async enqueueMutation(
    userId: string,
    entityType: EntityType,
    entityId: string,
    operation: MutationOperation,
    payload: Record<string, unknown> | null,
    nowIso: string
  ): Promise<string> {
    const mutationId = generateUuidV4();
    await this.db.runAsync(
      `INSERT INTO sync_outbox (
        mutation_id, user_id, entity_type, entity_id, operation,
        payload_json, client_timestamp, status, attempts, last_error, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, NULL, ?)`,
      [
        mutationId,
        userId,
        entityType,
        entityId,
        operation,
        payload ? JSON.stringify(payload) : null,
        nowIso,
        nowIso,
      ]
    );
    return mutationId;
  }

  async upsertFarm(
    userId: string,
    input: Omit<LocalFarm, "id" | "ownerId" | "version" | "syncStatus" | "updatedAt" | "deletedAt"> & {
      id?: string;
    }
  ): Promise<{ farm: LocalFarm; mutationId: string }> {
    const now = new Date().toISOString();
    const farmId = input.id || generateUuidV4();
    let mutationId = "";
    let nextVersion = 1;

    await this.db.withTransactionAsync(async () => {
      const existing = await this.db.getFirstAsync<{ version: number }>(
        "SELECT version FROM local_farms WHERE id = ?",
        [farmId]
      );
      nextVersion = existing ? existing.version + 1 : 1;

      await this.db.runAsync(
        `INSERT INTO local_farms (
          id, owner_id, nome, proprietario, endereco, email, telefone,
          version, sync_status, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, NULL)
        ON CONFLICT(id) DO UPDATE SET
          nome = excluded.nome,
          proprietario = excluded.proprietario,
          endereco = excluded.endereco,
          email = excluded.email,
          telefone = excluded.telefone,
          version = excluded.version,
          sync_status = 'PENDING',
          updated_at = excluded.updated_at,
          deleted_at = NULL`,
        [
          farmId,
          userId,
          input.nome.trim(),
          input.proprietario.trim(),
          input.endereco.trim(),
          input.email.trim(),
          input.telefone.trim(),
          nextVersion,
          now,
        ]
      );

      mutationId = await this.enqueueMutation(
        userId,
        "farm",
        farmId,
        "UPSERT",
        {
          id: farmId,
          ownerId: userId,
          nome: input.nome.trim(),
          proprietario: input.proprietario.trim(),
          endereco: input.endereco.trim(),
          email: input.email.trim(),
          telefone: input.telefone.trim(),
          version: nextVersion,
          updatedAt: now,
          deletedAt: null,
        },
        now
      );
    });

    return {
      farm: {
        id: farmId,
        ownerId: userId,
        nome: input.nome.trim(),
        proprietario: input.proprietario.trim(),
        endereco: input.endereco.trim(),
        email: input.email.trim(),
        telefone: input.telefone.trim(),
        version: nextVersion,
        syncStatus: "PENDING",
        updatedAt: now,
        deletedAt: null,
      },
      mutationId,
    };
  }

  async softDeleteFarm(userId: string, farmId: string): Promise<string> {
    const now = new Date().toISOString();
    let mutationId = "";

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        "UPDATE local_farms SET deleted_at = ?, updated_at = ?, version = version + 1, sync_status = 'PENDING' WHERE id = ?",
        [now, now, farmId]
      );
      await this.db.runAsync(
        "UPDATE local_animals SET deleted_at = ?, updated_at = ?, version = version + 1, sync_status = 'PENDING' WHERE farm_id = ?",
        [now, now, farmId]
      );
      await this.db.runAsync(
        "UPDATE local_inseminations SET deleted_at = ?, updated_at = ?, version = version + 1, sync_status = 'PENDING' WHERE farm_id = ?",
        [now, now, farmId]
      );

      mutationId = await this.enqueueMutation(
        userId,
        "farm",
        farmId,
        "DELETE",
        { id: farmId, ownerId: userId, deletedAt: now, updatedAt: now },
        now
      );
    });

    return mutationId;
  }

  async upsertAnimal(
    userId: string,
    input: Omit<LocalAnimal, "id" | "version" | "syncStatus" | "updatedAt" | "deletedAt"> & {
      id?: string;
    }
  ): Promise<{ animal: LocalAnimal; mutationId: string }> {
    const now = new Date().toISOString();
    const animalId = input.id || generateUuidV4();
    const sexo: AnimalSex = input.sexo === "M" ? "M" : "F";
    const isFemale = sexo === "F";
    const especie: SpeciesId = input.especie || "bovino";
    let mutationId = "";
    let nextVersion = 1;

    await this.db.withTransactionAsync(async () => {
      const existing = await this.db.getFirstAsync<{ version: number }>(
        "SELECT version FROM local_animals WHERE id = ?",
        [animalId]
      );
      nextVersion = existing ? existing.version + 1 : 1;

      await this.db.runAsync(
        `INSERT INTO local_animals (
          id, farm_id, especie, sexo, brinco, nome, raca, data_nascimento, peso_kg, obs,
          gestacao_dias_custom, cio, data_cio, prenha, data_prenha,
          version, sync_status, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, NULL)
        ON CONFLICT(id) DO UPDATE SET
          especie = excluded.especie,
          sexo = excluded.sexo,
          brinco = excluded.brinco,
          nome = excluded.nome,
          raca = excluded.raca,
          data_nascimento = excluded.data_nascimento,
          peso_kg = excluded.peso_kg,
          obs = excluded.obs,
          gestacao_dias_custom = excluded.gestacao_dias_custom,
          cio = excluded.cio,
          data_cio = excluded.data_cio,
          prenha = excluded.prenha,
          data_prenha = excluded.data_prenha,
          version = excluded.version,
          sync_status = 'PENDING',
          updated_at = excluded.updated_at,
          deleted_at = NULL`,
        [
          animalId,
          input.farmId,
          especie,
          sexo,
          input.brinco ?? null,
          input.nome.trim(),
          input.raca ?? null,
          input.dataNascimento ?? null,
          input.pesoKg,
          input.obs || "",
          input.gestacaoDiasCustom ?? null,
          isFemale && input.cio ? 1 : 0,
          isFemale && input.cio ? (input.dataCio ?? null) : null,
          isFemale && input.prenha ? 1 : 0,
          isFemale && input.prenha ? (input.dataPrenha ?? null) : null,
          nextVersion,
          now,
        ]
      );

      mutationId = await this.enqueueMutation(
        userId,
        "animal",
        animalId,
        "UPSERT",
        {
          id: animalId,
          farmId: input.farmId,
          especie,
          sexo,
          brinco: input.brinco ?? null,
          nome: input.nome.trim(),
          raca: input.raca ?? null,
          dataNascimento: input.dataNascimento ?? null,
          pesoKg: input.pesoKg,
          obs: input.obs || "",
          gestacaoDiasCustom: input.gestacaoDiasCustom ?? null,
          cio: isFemale ? Boolean(input.cio) : false,
          dataCio: isFemale && input.cio ? (input.dataCio ?? null) : null,
          prenha: isFemale ? Boolean(input.prenha) : false,
          dataPrenha: isFemale && input.prenha ? (input.dataPrenha ?? null) : null,
          version: nextVersion,
          updatedAt: now,
          deletedAt: null,
        },
        now
      );
    });

    return {
      animal: {
        ...input,
        id: animalId,
        especie,
        sexo,
        nome: input.nome.trim(),
        cio: isFemale ? Boolean(input.cio) : false,
        dataCio: isFemale && input.cio ? (input.dataCio ?? null) : null,
        prenha: isFemale ? Boolean(input.prenha) : false,
        dataPrenha: isFemale && input.prenha ? (input.dataPrenha ?? null) : null,
        version: nextVersion,
        syncStatus: "PENDING",
        updatedAt: now,
        deletedAt: null,
      },
      mutationId,
    };
  }

  async softDeleteAnimal(userId: string, farmId: string, animalId: string): Promise<string> {
    const now = new Date().toISOString();
    let mutationId = "";

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        "UPDATE local_animals SET deleted_at = ?, updated_at = ?, version = version + 1, sync_status = 'PENDING' WHERE id = ?",
        [now, now, animalId]
      );
      await this.db.runAsync(
        "UPDATE local_inseminations SET deleted_at = ?, updated_at = ?, version = version + 1, sync_status = 'PENDING' WHERE animal_id = ?",
        [now, now, animalId]
      );
      mutationId = await this.enqueueMutation(
        userId,
        "animal",
        animalId,
        "DELETE",
        { id: animalId, farmId, deletedAt: now, updatedAt: now },
        now
      );
    });

    return mutationId;
  }

  async upsertInsemination(
    userId: string,
    input: Omit<LocalInsemination, "id" | "version" | "syncStatus" | "updatedAt" | "deletedAt"> & {
      id?: string;
    }
  ): Promise<{ insemination: LocalInsemination; mutationId: string }> {
    const now = new Date().toISOString();
    const inseminationId = input.id || generateUuidV4();
    const reprodutor = input.reprodutorUsado.trim();
    let mutationId = "";
    let nextVersion = 1;

    await this.db.withTransactionAsync(async () => {
      const existing = await this.db.getFirstAsync<{ version: number }>(
        "SELECT version FROM local_inseminations WHERE id = ?",
        [inseminationId]
      );
      nextVersion = existing ? existing.version + 1 : 1;

      await this.db.runAsync(
        `INSERT INTO local_inseminations (
          id, animal_id, farm_id, data_inseminacao, data_confirmacao, data_previsao_parto,
          tipo_inseminacao, touro_usado, reprodutor_usado, resultado,
          version, sync_status, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, NULL)
        ON CONFLICT(id) DO UPDATE SET
          data_inseminacao = excluded.data_inseminacao,
          data_confirmacao = excluded.data_confirmacao,
          data_previsao_parto = excluded.data_previsao_parto,
          tipo_inseminacao = excluded.tipo_inseminacao,
          touro_usado = excluded.touro_usado,
          reprodutor_usado = excluded.reprodutor_usado,
          resultado = excluded.resultado,
          version = excluded.version,
          sync_status = 'PENDING',
          updated_at = excluded.updated_at,
          deleted_at = NULL`,
        [
          inseminationId,
          input.animalId,
          input.farmId,
          input.dataInseminacao,
          input.dataConfirmacao ?? null,
          input.dataPrevisaoParto ?? null,
          input.tipoInseminacao,
          reprodutor,
          reprodutor,
          input.resultado || "pendente",
          nextVersion,
          now,
        ]
      );

      mutationId = await this.enqueueMutation(
        userId,
        "insemination",
        inseminationId,
        "UPSERT",
        {
          id: inseminationId,
          animalId: input.animalId,
          farmId: input.farmId,
          dataInseminacao: input.dataInseminacao,
          dataConfirmacao: input.dataConfirmacao ?? null,
          dataPrevisaoParto: input.dataPrevisaoParto ?? null,
          tipoInseminacao: input.tipoInseminacao,
          reprodutorUsado: reprodutor,
          resultado: input.resultado || "pendente",
          version: nextVersion,
          updatedAt: now,
          deletedAt: null,
        },
        now
      );
    });

    return {
      insemination: {
        ...input,
        id: inseminationId,
        reprodutorUsado: reprodutor,
        version: nextVersion,
        syncStatus: "PENDING",
        updatedAt: now,
        deletedAt: null,
      },
      mutationId,
    };
  }

  async softDeleteInsemination(
    userId: string,
    farmId: string,
    animalId: string,
    inseminationId: string
  ): Promise<string> {
    const now = new Date().toISOString();
    let mutationId = "";

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        "UPDATE local_inseminations SET deleted_at = ?, updated_at = ?, version = version + 1, sync_status = 'PENDING' WHERE id = ?",
        [now, now, inseminationId]
      );
      mutationId = await this.enqueueMutation(
        userId,
        "insemination",
        inseminationId,
        "DELETE",
        { id: inseminationId, farmId, animalId, deletedAt: now, updatedAt: now },
        now
      );
    });

    return mutationId;
  }

  async listFarms(userId: string): Promise<LocalFarm[]> {
    const rows = await this.db.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM local_farms WHERE owner_id = ? AND deleted_at IS NULL ORDER BY nome ASC`,
      [userId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      ownerId: String(r.owner_id),
      nome: String(r.nome),
      proprietario: String(r.proprietario),
      endereco: String(r.endereco),
      email: String(r.email),
      telefone: String(r.telefone),
      version: Number(r.version),
      syncStatus: r.sync_status as "PENDING" | "SYNCED",
      updatedAt: String(r.updated_at),
      deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    }));
  }

  async listAnimalsByFarm(farmId: string): Promise<LocalAnimal[]> {
    const rows = await this.db.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM local_animals WHERE farm_id = ? AND deleted_at IS NULL ORDER BY nome ASC`,
      [farmId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      farmId: String(r.farm_id),
      especie: (r.especie as SpeciesId) || "bovino",
      sexo: (r.sexo as AnimalSex) || "F",
      brinco: r.brinco ? String(r.brinco) : null,
      nome: String(r.nome),
      raca: r.raca ? String(r.raca) : null,
      dataNascimento: r.data_nascimento ? String(r.data_nascimento) : null,
      pesoKg: Number(r.peso_kg),
      obs: String(r.obs || ""),
      gestacaoDiasCustom:
        r.gestacao_dias_custom !== null && r.gestacao_dias_custom !== undefined
          ? Number(r.gestacao_dias_custom)
          : null,
      cio: Boolean(r.cio),
      dataCio: r.data_cio ? String(r.data_cio) : null,
      prenha: Boolean(r.prenha),
      dataPrenha: r.data_prenha ? String(r.data_prenha) : null,
      version: Number(r.version),
      syncStatus: r.sync_status as "PENDING" | "SYNCED",
      updatedAt: String(r.updated_at),
      deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    }));
  }

  async countPendingMutations(userId: string): Promise<number> {
    const row = await this.db.getFirstAsync<{ total: number }>(
      "SELECT COUNT(*) as total FROM sync_outbox WHERE user_id = ? AND status = 'PENDING'",
      [userId]
    );
    return Number(row?.total ?? 0);
  }

  async listPendingMutations(userId: string, limit = 100): Promise<OutboxMutation[]> {
    const rows = await this.db.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM sync_outbox
       WHERE user_id = ? AND status = 'PENDING'
       ORDER BY created_at ASC
       LIMIT ?`,
      [userId, limit]
    );
    return rows.map((r) => ({
      mutationId: String(r.mutation_id),
      userId: String(r.user_id),
      entityType: r.entity_type as EntityType,
      entityId: String(r.entity_id),
      operation: r.operation as MutationOperation,
      payloadJson: r.payload_json ? String(r.payload_json) : null,
      clientTimestamp: String(r.client_timestamp),
      status: r.status as "PENDING" | "FAILED_PERMANENT",
      attempts: Number(r.attempts),
      lastError: r.last_error ? String(r.last_error) : null,
      createdAt: String(r.created_at),
    }));
  }

  /**
   * Só remove uma mutação da fila após confirmação explícita do Firebase Firestore.
   */
  async markMutationsAccepted(acceptedMutationIds: string[]): Promise<void> {
    if (acceptedMutationIds.length === 0) return;

    await this.db.withTransactionAsync(async () => {
      for (const mutationId of acceptedMutationIds) {
        const entry = await this.db.getFirstAsync<{ entity_type: EntityType; entity_id: string }>(
          "SELECT entity_type, entity_id FROM sync_outbox WHERE mutation_id = ?",
          [mutationId]
        );
        if (!entry) continue;

        await this.db.runAsync("DELETE FROM sync_outbox WHERE mutation_id = ?", [mutationId]);

        const remaining = await this.db.getFirstAsync<{ total: number }>(
          "SELECT COUNT(*) as total FROM sync_outbox WHERE entity_type = ? AND entity_id = ? AND status = 'PENDING'",
          [entry.entity_type, entry.entity_id]
        );

        if (Number(remaining?.total ?? 0) === 0) {
          const table =
            entry.entity_type === "farm"
              ? "local_farms"
              : entry.entity_type === "animal"
                ? "local_animals"
                : "local_inseminations";

          await this.db.runAsync(`UPDATE ${table} SET sync_status = 'SYNCED' WHERE id = ?`, [
            entry.entity_id,
          ]);
        }
      }
    });
  }

  async recordMutationFailure(mutationId: string, errorMessage: string): Promise<void> {
    await this.db.runAsync(
      "UPDATE sync_outbox SET attempts = attempts + 1, last_error = ? WHERE mutation_id = ?",
      [errorMessage.slice(0, 500), mutationId]
    );
  }

  async getSyncCursor(userId: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ last_server_cursor: string | null }>(
      "SELECT last_server_cursor FROM sync_state WHERE user_id = ?",
      [userId]
    );
    return row?.last_server_cursor ?? null;
  }

  async setSyncCursor(userId: string, cursor: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO sync_state (user_id, last_server_cursor, last_sync_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         last_server_cursor = excluded.last_server_cursor,
         last_sync_at = excluded.last_sync_at`,
      [userId, cursor, now]
    );
  }

  /**
   * Mescla dados vindos do Firestore SEM jamais sobrescrever entidades com pendências na sync_outbox.
   */
  async applyRemoteChanges(changes: {
    farms: Array<Record<string, unknown>>;
    animals: Array<Record<string, unknown>>;
    inseminations: Array<Record<string, unknown>>;
  }): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      for (const f of changes.farms) {
        const pending = await this.db.getFirstAsync<{ total: number }>(
          "SELECT COUNT(*) as total FROM sync_outbox WHERE entity_type = 'farm' AND entity_id = ? AND status = 'PENDING'",
          [f.id]
        );
        if (Number(pending?.total ?? 0) > 0) continue;

        await this.db.runAsync(
          `INSERT INTO local_farms (
            id, owner_id, nome, proprietario, endereco, email, telefone,
            version, sync_status, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            nome = excluded.nome,
            proprietario = excluded.proprietario,
            endereco = excluded.endereco,
            email = excluded.email,
            telefone = excluded.telefone,
            version = excluded.version,
            sync_status = 'SYNCED',
            updated_at = excluded.updated_at,
            deleted_at = excluded.deleted_at`,
          [
            f.id,
            f.ownerId,
            f.nome,
            f.proprietario,
            f.endereco,
            f.email,
            f.telefone,
            f.version ?? 1,
            f.updatedAt,
            f.deletedAt ?? null,
          ]
        );
      }

      for (const a of changes.animals) {
        const pending = await this.db.getFirstAsync<{ total: number }>(
          "SELECT COUNT(*) as total FROM sync_outbox WHERE entity_type = 'animal' AND entity_id = ? AND status = 'PENDING'",
          [a.id]
        );
        if (Number(pending?.total ?? 0) > 0) continue;

        await this.db.runAsync(
          `INSERT INTO local_animals (
            id, farm_id, especie, sexo, brinco, nome, raca, data_nascimento, peso_kg, obs,
            gestacao_dias_custom, cio, data_cio, prenha, data_prenha,
            version, sync_status, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            especie = excluded.especie,
            sexo = excluded.sexo,
            brinco = excluded.brinco,
            nome = excluded.nome,
            raca = excluded.raca,
            data_nascimento = excluded.data_nascimento,
            peso_kg = excluded.peso_kg,
            obs = excluded.obs,
            gestacao_dias_custom = excluded.gestacao_dias_custom,
            cio = excluded.cio,
            data_cio = excluded.data_cio,
            prenha = excluded.prenha,
            data_prenha = excluded.data_prenha,
            version = excluded.version,
            sync_status = 'SYNCED',
            updated_at = excluded.updated_at,
            deleted_at = excluded.deleted_at`,
          [
            a.id,
            a.farmId,
            a.especie ?? "bovino",
            a.sexo ?? "F",
            a.brinco ?? null,
            a.nome,
            a.raca ?? null,
            a.dataNascimento ?? null,
            Number(a.pesoKg ?? 0),
            a.obs ?? "",
            a.gestacaoDiasCustom ?? null,
            a.cio ? 1 : 0,
            a.dataCio ?? null,
            a.prenha ? 1 : 0,
            a.dataPrenha ?? null,
            a.version ?? 1,
            a.updatedAt,
            a.deletedAt ?? null,
          ]
        );
      }

      for (const ins of changes.inseminations) {
        const pending = await this.db.getFirstAsync<{ total: number }>(
          "SELECT COUNT(*) as total FROM sync_outbox WHERE entity_type = 'insemination' AND entity_id = ? AND status = 'PENDING'",
          [ins.id]
        );
        if (Number(pending?.total ?? 0) > 0) continue;

        const reprodutor = String(ins.reprodutorUsado || ins.touroUsado || "");
        await this.db.runAsync(
          `INSERT INTO local_inseminations (
            id, animal_id, farm_id, data_inseminacao, data_confirmacao, data_previsao_parto,
            tipo_inseminacao, touro_usado, reprodutor_usado, resultado,
            version, sync_status, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            data_inseminacao = excluded.data_inseminacao,
            data_confirmacao = excluded.data_confirmacao,
            data_previsao_parto = excluded.data_previsao_parto,
            tipo_inseminacao = excluded.tipo_inseminacao,
            touro_usado = excluded.touro_usado,
            reprodutor_usado = excluded.reprodutor_usado,
            resultado = excluded.resultado,
            version = excluded.version,
            sync_status = 'SYNCED',
            updated_at = excluded.updated_at,
            deleted_at = excluded.deleted_at`,
          [
            ins.id,
            ins.animalId,
            ins.farmId,
            ins.dataInseminacao,
            ins.dataConfirmacao ?? null,
            ins.dataPrevisaoParto ?? null,
            ins.tipoInseminacao,
            reprodutor,
            reprodutor,
            ins.resultado ?? "pendente",
            ins.version ?? 1,
            ins.updatedAt,
            ins.deletedAt ?? null,
          ]
        );
      }
    });
  }
}
