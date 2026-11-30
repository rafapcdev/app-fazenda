import { runLocalMigrations } from "./migrations";
import { SqlExecutor } from "./types";

let cachedExecutor: SqlExecutor | null = null;

/**
 * Abre o banco SQLite persistente no dispositivo usando `expo-sqlite`.
 * O carregamento dinâmico evita falhas em ambiente web ou testes unitários Node.
 */
export async function getOfflineDatabase(): Promise<SqlExecutor> {
  if (cachedExecutor) return cachedExecutor;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SQLite = require("expo-sqlite");
  const rawDb = await SQLite.openDatabaseAsync("farmcare_offline.db");

  const executor: SqlExecutor = {
    execAsync: (sql: string) => rawDb.execAsync(sql),
    runAsync: (sql: string, params: unknown[] = []) => rawDb.runAsync(sql, params),
    getAllAsync: <T>(sql: string, params: unknown[] = []) => rawDb.getAllAsync(sql, params) as Promise<T[]>,
    getFirstAsync: <T>(sql: string, params: unknown[] = []) => rawDb.getFirstAsync(sql, params) as Promise<T | null>,
    withTransactionAsync: async <T>(fn: () => Promise<T>): Promise<T> => {
      let result!: T;
      await rawDb.withExclusiveTransactionAsync(async () => {
        result = await fn();
      });
      return result;
    },
  };

  await runLocalMigrations(executor);
  cachedExecutor = executor;
  return executor;
}
