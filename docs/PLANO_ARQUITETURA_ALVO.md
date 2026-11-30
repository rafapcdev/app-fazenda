# Arquitetura Final — FarmCare (Simples, Segura, Multi-Espécies e Offline-First)

> **Princípio Diretor:** Máxima confiabilidade no campo com **mínima complexidade operacional**.  
> **Zero servidor próprio • Zero Redis • Zero infraestrutura para manter:** apenas **SQLite local no celular** + **Firebase (Auth + Firestore)**.

---

## 1. Visão Geral da Arquitetura

```mermaid
flowchart TB
    subgraph Mobile["App Mobile (Expo / React Native)"]
        UI["Telas Multi-Espécies\nFazendas • Plantel • Reprodução • Métricas"]
        Auth["Firebase Auth\nSessão persistida em AsyncStorage\n(Nunca desloga no campo sem sinal)"]
        SQLite[("SQLite Local (WAL + FULL sync)\nMigrations Versionadas (v1 → v2)\nlocal_farms | local_animals | local_inseminations\nsync_outbox | sync_state")]
        Sync["FirestoreSyncEngine\nPush FIFO idempotente + Pull incremental"]
    end

    subgraph Firebase["Firebase (Gerenciado — Sem Servidor Próprio)"]
        FBAuth["Firebase Authentication"]
        FS[("Cloud Firestore (Subcoleções Versionadas)\nusers/{uid}/farms/{farmId}\nusers/{uid}/farms/{farmId}/animals/{animalId}\nusers/{uid}/farms/{farmId}/animals/{animalId}/inseminations/{id}")]
        Rules["firestore.rules (Versionado no Git)\nIsolamento por usuário + validação de tipos + soft delete"]
    end

    UI -->|"100% leitura/escrita local"| SQLite
    UI --> Auth
    Auth <--> FBAuth
    SQLite <-->|"Envia outbox PENDING\nSó limpa após confirmação"| Sync
    Sync <--> FS
    Rules -.-> FS
```

---

## 2. Garantias de "Zero Perda de Dados" (Offline-First)

Implementado em `src/offline/`:
1. **Disco antes da nuvem (`migrations.ts` + `database.ts`):** O SQLite local abre com `PRAGMA journal_mode = WAL;` e `PRAGMA synchronous = FULL;`, resistindo a fechamento forçado do app ou bateria acabando no curral.
2. **Transação Atômica + Fila Imutável (`outboxRepository.ts`):** Toda criação, edição ou exclusão grava **na mesma transação** o dado na tabela local (`sync_status = 'PENDING'`) e o evento na tabela `sync_outbox` com `mutation_id` (UUID v4).
3. **Confirmação Explícita (`firestoreSyncEngine.ts`):** Um item só sai da `sync_outbox` e passa para `SYNCED` **depois que o Firestore confirmar a gravação** (`setDoc(..., { merge: true })` com `lastMutationId` e `schemaVersion: 2`).
4. **Resiliência a Quedas de Sinal:** Se o 4G cair no meio do envio, o motor para sem apagar nada e retoma exatamente do item pendente quando a conexão voltar.
5. **Proteção no Pull:** Alterações baixadas do Firestore **nunca sobrescrevem** um registro que ainda tenha edições `PENDING` na `sync_outbox`.
6. **Proteção no Logout (`canSafelySignOut`):** Verifica se existem alterações pendentes no aparelho antes de encerrar a sessão, impedindo perda acidental.
7. **Soft Delete (`deletedAt`):** Exclusões nunca removem fisicamente os dados sem confirmação; marcam `deletedAt` para propagar com segurança entre dispositivos.

---

## 3. Versionamento do Banco de Dados

- **SQLite Local (`src/offline/migrations.ts`):** Tabela `local_migrations` aplica automaticamente migrations sequenciais e transacionais no boot do app:
  - `v1 — 0001_offline_initial_schema`: fazendas, animais, inseminações, `sync_outbox` e `sync_state`.
  - `v2 — 0002_multi_species_reproduction`: colunas `especie`, `sexo`, `gestacao_dias_custom`, `reprodutor_usado` e índice composto `(farm_id, especie, sexo)`.
- **Firestore (`firestore.rules` + `firestore.indexes.json` + `firebase.json`):**
  - Todos os documentos gravam `schemaVersion: 2` e `version` monotônico.
  - Regras de segurança versionadas no Git em `firestore.rules` (isolamento estrito por `request.auth.uid == uid`, validação de tipos/enums/limites e bloqueio de deleção física).

---

## 4. Criação e Reprodução Multi-Espécies (`src/domain/species.ts` + `functions/app.js`)

| Espécie | ID | Gestação Padrão | Ciclo Estral | Rótulo do Reprodutor |
| :--- | :--- | :---: | :---: | :--- |
| **Bovino (Gado)** | `bovino` | 285 dias | 21 dias | Touro |
| **Bubalino (Búfalo)** | `bubalino` | 310 dias | 21 dias | Touro / Búfalo |
| **Equino (Cavalo)** | `equino` | 340 dias | 21 dias | Garanhão |
| **Suíno (Porco)** | `suino` | 114 dias | 21 dias | Cachaço |
| **Ovino (Ovelha)** | `ovino` | 150 dias | 17 dias | Carneiro |
| **Caprino (Cabra)** | `caprino` | 150 dias | 21 dias | Bode |
| **Outra espécie** | `outro` | Configurável | 21 dias | Reprodutor |

- **Separação por Sexo (`F` / `M`):** Animais machos não exibem controles de *Cio*, *Prenha* nem botão de *Reprodução / Cobertura*, e as taxas zootécnicas (*Taxa de Serviço*, *Taxa de Detecção de Cio*, *Taxa de Concepção*, *Taxa de Prenhez*) são calculadas exclusivamente sobre **Fêmeas (Matrizes)**, sem divisão por zero.

---

## 5. Próximo Passo para Publicar no Firebase

1. Copie `.env.example` para `.env` e preencha suas chaves `EXPO_PUBLIC_FIREBASE_*`.
2. Instale o pacote `expo-sqlite` no projeto mobile quando for ativar o armazenamento local nas telas (`npx expo install expo-sqlite @react-native-community/netinfo`).
3. Publique as regras e índices versionados no seu projeto Firebase:
   ```bash
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```
