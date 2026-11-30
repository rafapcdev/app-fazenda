import { AnimalSex, SpeciesId } from "../domain/species";

export type EntityType = "farm" | "animal" | "insemination";
export type MutationOperation = "UPSERT" | "DELETE";
export type SyncStatus = "PENDING" | "SYNCED";

export const CURRENT_SCHEMA_VERSION = 2;

export interface LocalFarm {
  id: string;
  ownerId: string;
  nome: string;
  proprietario: string;
  endereco: string;
  email: string;
  telefone: string;
  version: number;
  syncStatus: SyncStatus;
  updatedAt: string;
  deletedAt: string | null;
}

export interface LocalAnimal {
  id: string;
  farmId: string;
  especie: SpeciesId;
  sexo: AnimalSex;
  brinco: string | null;
  nome: string;
  raca: string | null;
  dataNascimento: string | null;
  pesoKg: number;
  obs: string;
  gestacaoDiasCustom: number | null;
  cio: boolean;
  dataCio: string | null;
  prenha: boolean;
  dataPrenha: string | null;
  version: number;
  syncStatus: SyncStatus;
  updatedAt: string;
  deletedAt: string | null;
}

export interface LocalInsemination {
  id: string;
  animalId: string;
  farmId: string;
  dataInseminacao: string;
  dataConfirmacao: string | null;
  dataPrevisaoParto: string | null;
  tipoInseminacao: string;
  reprodutorUsado: string;
  resultado: "pendente" | "positiva" | "negativa";
  version: number;
  syncStatus: SyncStatus;
  updatedAt: string;
  deletedAt: string | null;
}

export interface OutboxMutation {
  mutationId: string;
  userId: string;
  entityType: EntityType;
  entityId: string;
  operation: MutationOperation;
  payloadJson: string | null;
  clientTimestamp: string;
  status: "PENDING" | "FAILED_PERMANENT";
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

export interface SqlExecutor {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: unknown[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params?: unknown[]): Promise<T | null>;
  withTransactionAsync<T>(fn: () => Promise<T>): Promise<T>;
}
