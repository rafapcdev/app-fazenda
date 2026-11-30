import { SqlExecutor } from "./types";

interface LocalMigration {
  version: number;
  name: string;
  sql: string;
}

/**
 * Migrations versionadas do banco SQLite local do celular.
 * Cada alteração estrutural recebe uma nova versão incremental (nunca altere uma migration antiga).
 */
export const LOCAL_MIGRATIONS: LocalMigration[] = [
  {
    version: 1,
    name: "0001_offline_initial_schema",
    sql: `
      CREATE TABLE IF NOT EXISTS local_migrations (
        version INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_farms (
        id TEXT PRIMARY KEY NOT NULL,
        owner_id TEXT NOT NULL,
        nome TEXT NOT NULL,
        proprietario TEXT NOT NULL,
        endereco TEXT NOT NULL,
        email TEXT NOT NULL,
        telefone TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_local_farms_owner ON local_farms(owner_id);

      CREATE TABLE IF NOT EXISTS local_animals (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        brinco TEXT,
        nome TEXT NOT NULL,
        raca TEXT,
        data_nascimento TEXT,
        peso_kg REAL NOT NULL DEFAULT 0,
        obs TEXT NOT NULL DEFAULT '',
        cio INTEGER NOT NULL DEFAULT 0,
        data_cio TEXT,
        prenha INTEGER NOT NULL DEFAULT 0,
        data_prenha TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_local_animals_farm ON local_animals(farm_id);

      CREATE TABLE IF NOT EXISTS local_inseminations (
        id TEXT PRIMARY KEY NOT NULL,
        animal_id TEXT NOT NULL,
        farm_id TEXT NOT NULL,
        data_inseminacao TEXT NOT NULL,
        data_confirmacao TEXT,
        data_previsao_parto TEXT,
        tipo_inseminacao TEXT NOT NULL,
        touro_usado TEXT NOT NULL,
        resultado TEXT NOT NULL DEFAULT 'pendente',
        version INTEGER NOT NULL DEFAULT 1,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_local_inseminations_animal ON local_inseminations(animal_id);

      CREATE TABLE IF NOT EXISTS sync_outbox (
        mutation_id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        payload_json TEXT,
        client_timestamp TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sync_outbox_user_status ON sync_outbox(user_id, status, created_at);

      CREATE TABLE IF NOT EXISTS sync_state (
        user_id TEXT PRIMARY KEY NOT NULL,
        last_server_cursor TEXT,
        last_sync_at TEXT
      );
    `,
  },
  {
    version: 2,
    name: "0002_multi_species_reproduction",
    sql: `
      ALTER TABLE local_animals ADD COLUMN especie TEXT NOT NULL DEFAULT 'bovino';
      ALTER TABLE local_animals ADD COLUMN sexo TEXT NOT NULL DEFAULT 'F';
      ALTER TABLE local_animals ADD COLUMN gestacao_dias_custom INTEGER;
      ALTER TABLE local_inseminations ADD COLUMN reprodutor_usado TEXT;
      UPDATE local_inseminations SET reprodutor_usado = touro_usado WHERE reprodutor_usado IS NULL;
      CREATE INDEX IF NOT EXISTS idx_local_animals_species ON local_animals(farm_id, especie, sexo);
    `,
  },
  {
    version: 3,
    name: "0003_management_sisbov_movements_costs",
    sql: `
      ALTER TABLE local_farms ADD COLUMN area_ha REAL NOT NULL DEFAULT 0;
      ALTER TABLE local_farms ADD COLUMN preco_arroba REAL NOT NULL DEFAULT 320;
      ALTER TABLE local_farms ADD COLUMN rendimento_carcaca_pct REAL NOT NULL DEFAULT 50;

      ALTER TABLE local_animals ADD COLUMN sisbov TEXT;
      ALTER TABLE local_animals ADD COLUMN fase TEXT NOT NULL DEFAULT 'cria';
      ALTER TABLE local_animals ADD COLUMN pasto TEXT NOT NULL DEFAULT 'Pasto Geral';
      ALTER TABLE local_animals ADD COLUMN peso_nascimento REAL;
      ALTER TABLE local_animals ADD COLUMN peso_desmama REAL;
      ALTER TABLE local_animals ADD COLUMN desmamado INTEGER NOT NULL DEFAULT 0;

      CREATE TABLE IF NOT EXISTS local_movements (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        animal_id TEXT NOT NULL,
        animal_nome TEXT NOT NULL,
        animal_brinco TEXT,
        animal_sisbov TEXT,
        origem TEXT NOT NULL,
        destino TEXT NOT NULL,
        motivo TEXT NOT NULL DEFAULT 'Manejo',
        data TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_local_movements_farm ON local_movements(farm_id, data);

      CREATE TABLE IF NOT EXISTS local_weighings (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        animal_id TEXT NOT NULL,
        data TEXT NOT NULL,
        peso_kg REAL NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_local_weighings_animal ON local_weighings(animal_id, data);

      CREATE TABLE IF NOT EXISTS local_costs (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        categoria TEXT NOT NULL,
        descricao TEXT NOT NULL,
        valor REAL NOT NULL,
        data TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_local_costs_farm ON local_costs(farm_id, data);
    `,
  },
  {
    version: 4,
    name: "0004_inventory_protocols_hardware",
    sql: `
      CREATE TABLE IF NOT EXISTS local_inventory (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        nome TEXT NOT NULL,
        categoria TEXT NOT NULL DEFAULT 'medicamento',
        unidade TEXT NOT NULL DEFAULT 'doses',
        quantidade REAL NOT NULL DEFAULT 0,
        estoque_minimo REAL NOT NULL DEFAULT 5,
        lote TEXT,
        validade TEXT,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_local_inventory_farm ON local_inventory(farm_id, categoria);

      CREATE TABLE IF NOT EXISTS local_inventory_logs (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        tipo TEXT NOT NULL,
        quantidade REAL NOT NULL,
        saldo_posterior REAL NOT NULL,
        animal_id TEXT,
        motivo TEXT NOT NULL,
        data TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_protocol_executions (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        protocolo_nome TEXT NOT NULL,
        especie TEXT NOT NULL DEFAULT 'bovino',
        animal_ids_json TEXT NOT NULL,
        etapas_json TEXT NOT NULL,
        data_inicio TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'em_andamento',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 5,
    name: "0005_field_map_deaths_nutrition_media_geo",
    sql: `
      ALTER TABLE local_animals ADD COLUMN status TEXT NOT NULL DEFAULT 'ativo';
      ALTER TABLE local_animals ADD COLUMN lat REAL;
      ALTER TABLE local_animals ADD COLUMN lng REAL;

      CREATE TABLE IF NOT EXISTS local_paddocks (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        nome TEXT NOT NULL,
        area_ha REAL NOT NULL DEFAULT 25,
        forrageira TEXT NOT NULL DEFAULT 'Braquiária',
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_deaths (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        animal_id TEXT NOT NULL,
        animal_nome TEXT NOT NULL,
        animal_brinco TEXT,
        causa TEXT NOT NULL,
        pasto TEXT,
        obs TEXT,
        photo_uri TEXT,
        audio_uri TEXT,
        lat REAL,
        lng REAL,
        data TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_nutrition (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        pasto TEXT NOT NULL,
        tipo TEXT NOT NULL,
        quantidade REAL NOT NULL,
        unidade TEXT NOT NULL DEFAULT 'kg',
        obs TEXT,
        lat REAL,
        lng REAL,
        data TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_field_notes (
        id TEXT PRIMARY KEY NOT NULL,
        farm_id TEXT NOT NULL,
        animal_id TEXT,
        pasto TEXT,
        texto TEXT NOT NULL,
        photo_uri TEXT,
        audio_uri TEXT,
        lat REAL,
        lng REAL,
        data TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'PENDING',
        updated_at TEXT NOT NULL
      );
    `,
  },
];

export async function runLocalMigrations(db: SqlExecutor): Promise<void> {
  // Garante durabilidade em disco (WAL + FULL resistem a quedas bruscas e bateria zerando)
  await db.execAsync("PRAGMA journal_mode = WAL;");
  await db.execAsync("PRAGMA synchronous = FULL;");
  await db.execAsync("PRAGMA foreign_keys = ON;");

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS local_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.getAllAsync<{ version: number }>(
    "SELECT version FROM local_migrations ORDER BY version ASC"
  );
  const appliedSet = new Set(appliedRows.map((r) => r.version));

  for (const migration of LOCAL_MIGRATIONS) {
    if (appliedSet.has(migration.version)) continue;

    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.sql);
      await db.runAsync(
        "INSERT INTO local_migrations (version, name, applied_at) VALUES (?, ?, ?)",
        [migration.version, migration.name, new Date().toISOString()]
      );
    });
  }
}
