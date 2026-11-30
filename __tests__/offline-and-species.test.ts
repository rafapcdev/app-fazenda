import { DatabaseSync } from "node:sqlite";
import {
  getAllowedSpeciesForFarm,
  getFarmPhaseOptions,
  getGestationDays,
  getSpeciesInfo,
  isSisbovSpecies,
  resolveFarmCriadouroInfo,
  SPECIES_CATALOG,
} from "../src/domain/species";
import { runLocalMigrations } from "../src/offline/migrations";
import { OfflineRepository } from "../src/offline/outboxRepository";
import { FirestoreSyncEngine, FirestoreSyncTransport } from "../src/offline/firestoreSyncEngine";
import { OutboxMutation, SqlExecutor } from "../src/offline/types";

/**
 * Adaptador real de SQLite em memória (via node:sqlite nativo do Node 24)
 * para validar migrations versionadas v1+v2, transações atômicas e outbox.
 */
function createNodeSqliteExecutor(): SqlExecutor {
  const raw = new DatabaseSync(":memory:");

  return {
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async runAsync(sql: string, params: unknown[] = []) {
      const stmt = raw.prepare(sql);
      return stmt.run(...(params as (string | number | null)[]));
    },
    async getAllAsync<T>(sql: string, params: unknown[] = []) {
      const stmt = raw.prepare(sql);
      return stmt.all(...(params as (string | number | null)[])) as T[];
    },
    async getFirstAsync<T>(sql: string, params: unknown[] = []) {
      const stmt = raw.prepare(sql);
      const row = stmt.get(...(params as (string | number | null)[]));
      return (row as T) ?? null;
    },
    async withTransactionAsync<T>(fn: () => Promise<T>) {
      raw.exec("BEGIN");
      try {
        const res = await fn();
        raw.exec("COMMIT");
        return res;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

describe("Catálogo Multi-Espécies (Domínio)", () => {
  it("retorna dias corretos de gestação por espécie", () => {
    expect(getGestationDays("bovino")).toBe(285);
    expect(getGestationDays("bubalino")).toBe(310);
    expect(getGestationDays("equino")).toBe(340);
    expect(getGestationDays("suino")).toBe(114);
    expect(getGestationDays("ovino")).toBe(150);
    expect(getGestationDays("caprino")).toBe(150);
    expect(getGestationDays("outro", 63)).toBe(63);
    expect(getSpeciesInfo("equino").sireLabel).toBe("Garanhão");
    expect(getSpeciesInfo("suino").sireLabel).toBe("Cachaço");
    expect(Object.keys(SPECIES_CATALOG).length).toBeGreaterThanOrEqual(7);
  });

  it("filtra espécies, raças, SISBOV, fases e produção exclusivamente para cada tipo de criadouro", () => {
    const canilSpecies = getAllowedSpeciesForFarm({ tipoCriadouro: "canil" });
    expect(canilSpecies.map((s) => s.id)).toEqual(["canino"]);
    expect(canilSpecies[0].breeds).toContain("American Bully");
    expect(isSisbovSpecies("canino")).toBe(false);
    expect(resolveFarmCriadouroInfo({ tipoCriadouro: "canil" }).allowedProductionTypes).toEqual([
      "ninhadas",
      "outro",
    ]);
    expect(getFarmPhaseOptions({ tipoCriadouro: "canil" }).map((p) => p.label)).toEqual([
      "Filhote",
      "Jovem",
      "Adulto / Matriz",
    ]);

    const gatilSpecies = getAllowedSpeciesForFarm({ tipoCriadouro: "gatil" });
    expect(gatilSpecies.map((s) => s.id)).toEqual(["felino"]);
    expect(gatilSpecies[0].breeds).toContain("Maine Coon");

    const aviarioSpecies = getAllowedSpeciesForFarm({ tipoCriadouro: "aviario" });
    expect(aviarioSpecies.map((s) => s.id)).toEqual(["ave", "pato"]);

    const caprilSpecies = getAllowedSpeciesForFarm({ tipoCriadouro: "capril_ovino" });
    expect(caprilSpecies.map((s) => s.id)).toEqual(["ovino", "caprino"]);

    expect(isSisbovSpecies("bovino")).toBe(true);
    expect(isSisbovSpecies("bubalino")).toBe(true);

    const mistoSpecies = getAllowedSpeciesForFarm({ tipoCriadouro: "misto" });
    expect(mistoSpecies.length).toBe(13);
  });
});

describe("Offline-First SQLite + Outbox + Firestore Sync (Zero Perda de Dados)", () => {
  it("aplica migrations versionadas v1 e v2 de forma idempotente", async () => {
    const db = createNodeSqliteExecutor();
    await runLocalMigrations(db);
    await runLocalMigrations(db);

    const applied = await db.getAllAsync<{ version: number; name: string }>(
      "SELECT version, name FROM local_migrations ORDER BY version ASC"
    );
    expect(applied.map((m) => m.version)).toEqual([1, 2, 3, 4, 5]);
  });

  it("salva fazenda e animais de múltiplas espécies offline, resiste à queda de rede e sincroniza sem perder nada", async () => {
    const db = createNodeSqliteExecutor();
    await runLocalMigrations(db);
    const repo = new OfflineRepository(db);
    const userId = "uid-produtor-1";

    const { farm } = await repo.upsertFarm(userId, {
      nome: "Fazenda Esperança",
      proprietario: "Rafael",
      endereco: "Zona Rural KM 12",
      email: "contato@fazenda.com.br",
      telefone: "11999998888",
    });

    const { animal: vaca } = await repo.upsertAnimal(userId, {
      farmId: farm.id,
      especie: "bovino",
      sexo: "F",
      brinco: "BR-001",
      nome: "Mimosa",
      raca: "Nelore",
      dataNascimento: "2022-04-10",
      pesoKg: 480,
      obs: "Matriz principal",
      gestacaoDiasCustom: null,
      cio: true,
      dataCio: "2026-11-01",
      prenha: false,
      dataPrenha: null,
    });

    const { animal: porca } = await repo.upsertAnimal(userId, {
      farmId: farm.id,
      especie: "suino",
      sexo: "F",
      brinco: "SU-010",
      nome: "Estrela",
      raca: "Landrace",
      dataNascimento: "2024-01-15",
      pesoKg: 165,
      obs: "",
      gestacaoDiasCustom: null,
      cio: false,
      dataCio: null,
      prenha: true,
      dataPrenha: "2026-10-15",
    });

    const { animal: garanhao } = await repo.upsertAnimal(userId, {
      farmId: farm.id,
      especie: "equino",
      sexo: "M",
      brinco: "EQ-007",
      nome: "Trovão",
      raca: "Mangalarga",
      dataNascimento: "2020-08-20",
      pesoKg: 510,
      obs: "Reprodutor",
      gestacaoDiasCustom: null,
      cio: true,
      dataCio: "2026-11-01",
      prenha: true,
      dataPrenha: "2026-11-01",
    });

    // Macho não pode ficar marcado como em cio ou prenha
    expect(garanhao.cio).toBe(false);
    expect(garanhao.prenha).toBe(false);

    await repo.upsertInsemination(userId, {
      animalId: porca.id,
      farmId: farm.id,
      dataInseminacao: "2026-10-01",
      dataConfirmacao: "2026-10-25",
      dataPrevisaoParto: "2027-01-23",
      tipoInseminacao: "Inseminação artificial",
      reprodutorUsado: "Cachaço Duroc 09",
      resultado: "positiva",
    });

    expect(await repo.countPendingMutations(userId)).toBe(5);

    let online = false;
    let callsBeforeDrop = 0;
    const pushedToFirestore: OutboxMutation[] = [];

    const transport: FirestoreSyncTransport = {
      async pushMutation(_uid, mutation) {
        if (!online) {
          callsBeforeDrop += 1;
          if (callsBeforeDrop >= 3) {
            throw new Error("NETWORK_UNAVAILABLE");
          }
        }
        pushedToFirestore.push(mutation);
      },
      async pullChanges() {
        return { farms: [], animals: [], inseminations: [] };
      },
    };

    const syncEngine = new FirestoreSyncEngine(repo, transport);

    // Bloqueia logout seguro enquanto há dados pendentes no aparelho
    const signOutBefore = await syncEngine.canSafelySignOut(userId);
    expect(signOutBefore.allowed).toBe(false);
    expect(signOutBefore.pendingCount).toBe(5);

    // Rede cai no meio do envio (após 2 mutações): as 3 restantes continuam intactas
    const partialResult = await syncEngine.syncNow(userId);
    expect(partialResult.status).toBe("offline");
    expect(partialResult.pushedCount).toBe(2);
    expect(partialResult.remainingPendingCount).toBe(3);
    expect(await repo.countPendingMutations(userId)).toBe(3);

    // Sinal volta: envia as 3 restantes sem duplicar nem perder nada
    online = true;
    const finalResult = await syncEngine.syncNow(userId);
    expect(finalResult.status).toBe("synced");
    expect(finalResult.pushedCount).toBe(3);
    expect(finalResult.remainingPendingCount).toBe(0);
    expect(pushedToFirestore).toHaveLength(5);

    const signOutAfter = await syncEngine.canSafelySignOut(userId);
    expect(signOutAfter.allowed).toBe(true);

    const savedAnimals = await repo.listAnimalsByFarm(farm.id);
    expect(savedAnimals).toHaveLength(3);
    expect(savedAnimals.every((a) => a.syncStatus === "SYNCED")).toBe(true);
    expect(savedAnimals.find((a) => a.id === vaca.id)?.especie).toBe("bovino");
    expect(savedAnimals.find((a) => a.id === porca.id)?.especie).toBe("suino");
    expect(savedAnimals.find((a) => a.id === garanhao.id)?.especie).toBe("equino");
  });

  it("pull do Firestore NUNCA sobrescreve edição local pendente na sync_outbox", async () => {
    const db = createNodeSqliteExecutor();
    await runLocalMigrations(db);
    const repo = new OfflineRepository(db);
    const userId = "uid-produtor-2";

    const { farm } = await repo.upsertFarm(userId, {
      nome: "Sítio Novo (Editado Offline)",
      proprietario: "João",
      endereco: "Estrada 1",
      email: "joao@sitio.com.br",
      telefone: "11988887777",
    });

    await repo.applyRemoteChanges({
      farms: [
        {
          id: farm.id,
          ownerId: userId,
          nome: "Sítio Velho (Versão Nuvem)",
          proprietario: "João",
          endereco: "Estrada 1",
          email: "joao@sitio.com.br",
          telefone: "11988887777",
          version: 1,
          updatedAt: new Date().toISOString(),
          deletedAt: null,
        },
      ],
      animals: [],
      inseminations: [],
    });

    const farms = await repo.listFarms(userId);
    expect(farms[0].nome).toBe("Sítio Novo (Editado Offline)");
    expect(farms[0].syncStatus).toBe("PENDING");
  });
});
