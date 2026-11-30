# Documentação Técnica Completa — FarmCare (`app-fazenda`)

> **Versão do Documento:** 2.0  
> **Escopo:** Arquitetura de Software, Decisões de Engenharia (ADRs), Matriz de Requisitos Cumpridos e Auditoria de Conformidade com a **LGPD (Lei nº 13.709/2018)**  
> **Plataformas:** Android • iOS • Web (React Native `0.76.9` + Expo SDK `52` + Expo Router `v4` + Firebase `v11`)

---

## 1. Visão Geral do Software

O **FarmCare** é uma plataforma mobile de **gestão pecuária e zootécnica multi-espécies** projetada para operar no ambiente real do campo — incluindo pastos e currais sem sinal de internet. Ele cobre o ciclo completo de **Cria, Recria, Engorda e Reprodução**, integrando:

- Controle patrimonial e financeiro (**Mapa Gerencial da `@`**, custos operacionais, custo unitário por animal e produtividade em `@/ha/ano`);
- Operação de campo (**Assistente por Voz BOS**, mapa visual de **Taxa de Lotação `UA/ha`**, movimentações internas, lançamentos rápidos de nascimento, morte com histórico, nutrição no mapa e observações com foto/áudio/GPS);
- Manejo sanitário e reprodutivo (**Protocolos Reprodutivos** com **saída automática de medicamentos e sêmen**);
- Hardware de curral (**Leitores RFID ISO 11784/11785, Leitores de Brincos e Balanças Eletrônicas**);
- Conformidade agropecuária (**Emissão de Anexos SISBOV VII, VIII e IX** e relatórios operacionais customizáveis);
- Autenticação segura (**E-mail/Senha + OAuth 2.0 Google e Facebook**) e motor **Offline-First com SQLite local versionado (`v1→v5`)** sincronizado diretamente com o **Firebase Firestore**.

---

## 2. Arquitetura do Software

### 2.1 Visão Macro (Arquitetura Zero-Server + Offline-First)

O software adota uma arquitetura **Offline-First sem servidor próprio**: o celular mantém a fonte imediata de leitura/escrita em disco (**SQLite WAL + Fila `sync_outbox`**) e sincroniza diretamente com o **Firebase (Authentication + Cloud Firestore)** protegido por **`firestore.rules`** versionadas no repositório.

```mermaid
flowchart TB
    subgraph Client["Aplicativo Mobile (Android / iOS / Web — Expo Router)"]
        UI["Camada de Apresentação\nDesign System Agritech + Paginação + Lazy Tabs"]
        VoiceHW["Entradas de Campo\nVoz BOS • RFID/Brinco • Balança • GPS • Foto/Áudio"]
        Domain["Camada de Domínio (Pura & Testável)\nMulti-Espécies • Zootecnia • Finanças (@) • SISBOV • Protocolos"]
        Auth["Camada de Autenticação\nAuthContext (E-mail/Senha + OAuth 2.0 Google/Facebook)"]
        SQLite[("Banco Local SQLite (WAL + FULL)\nMigrations v1 → v5\nlocal_farms | local_animals | local_inseminations\nlocal_movements | local_weighings | local_costs\nlocal_inventory | local_deaths | local_nutrition\nsync_outbox | sync_state")]
        Sync["FirestoreSyncEngine\nPush FIFO Idempotente + Pull Protegido"]
    end

    subgraph Cloud["Firebase (BaaS Gerenciado — Zero Servidor Próprio)"]
        FBAuth["Firebase Authentication\nE-mail/Senha • Google OAuth2 • Facebook OAuth2"]
        FS[("Cloud Firestore\nusers/{uid}/farms/{farmId}/animals/{animalId}/inseminations/{id}")]
        Rules["firestore.rules + firestore.indexes.json\nIsolamento por UID + Validação de Schema + Soft Delete"]
    end

    UI --> Domain
    VoiceHW --> Domain
    UI --> Auth
    UI --> SQLite
    SQLite <--> Sync
    Auth <--> FBAuth
    Sync <--> FS
    Rules -.-> FS
```

### 2.2 Organização do Código (Separação de Responsabilidades)

```text
app-fazenda/
├── app/                                # Roteamento Expo Router (composição de telas)
│   ├── _layout.jsx                     # Root Stack + AuthProvider + AuthWrapper
│   ├── index.jsx                       # Fazendas (hero resumo, busca, paginação, área ha/@)
│   ├── login/index.jsx                 # Login E-mail/Senha + OAuth 2.0 Google & Facebook
│   ├── animals/[id].jsx                # 7 abas com Lazy Loading (TabView lazy)
│   └── inseminacao/[id].jsx            # Reprodução multi-espécies + baixa automática estoque
├── components/
│   ├── ui/                             # Primitivas reutilizáveis (AnimatedPressable, Badge,
│   │                                   # SkeletonCard, EmptyState, SearchFilterBar, PaginationFooter)
│   ├── cards/                          # Cards dedicados (FarmCard, AnimalCard, InseminationCard)
│   ├── routes/                         # Abas da fazenda (ListRoute, FieldMapRoute,
│   │                                   # InventoryProtocolsRoute, MovementsRoute,
│   │                                   # ManagerialRoute, MetricsRoute, ReportsRoute)
│   ├── AnimalModal.jsx                 # Cadastro/edição multi-espécies + fase + SISBOV + cria
│   ├── AnimalDetailModal.jsx           # Consulta de animal + Gráfico LineChart de Evolução de Peso
│   └── SyncStatusBanner.tsx            # Banner transparente de estado Offline/Online/Pendências
├── hooks/
│   └── usePagination.js                # Hook reutilizável de paginação incremental
├── functions/                          # Regras de negócio desacopladas da UI
│   ├── app.js                          # Catálogo de espécies, validações, datas ISO, taxas base
│   ├── livestock.js                    # Cria, Recria/Engorda (GMD), Mapa da @, SISBOV, Relatórios
│   ├── inventoryProtocols.js           # Saída automática de estoque + Protocolos Reprodutivos
│   └── fieldOperations.js              # Parser de voz BOS, Taxa de Lotação UA/ha, Evolução de Peso
├── src/                                # Módulos TypeScript estritos (arquitetura alvo)
│   ├── domain/species.ts               # Tipagem forte do catálogo multi-espécies
│   ├── auth/oauth2.ts                  # OAuth 2.0 Google/Facebook (URLs, state anti-CSRF, parser)
│   ├── hardware/fieldHardware.ts       # Parsers RFID ISO 11784/SISBOV, balanças e UUIDs BLE
│   ├── field/geoAndMedia.ts            # Captura cross-platform de GPS, Foto e Áudio
│   └── offline/                        # Motor Offline-First (migrations v1..v5, outbox, sync)
├── styles/
│   ├── theme.js                        # Design Tokens (cores, espaçamentos, raios, sombras)
│   └── app.js                          # Estilos compartilhados baseados nos tokens
├── firestore.rules                     # Regras de segurança versionadas (default-deny + tenant)
├── firestore.indexes.json              # Índices compostos versionados
├── firebase.json                       # Configuração declarativa de Firestore e Auth
└── __tests__/                          # 8 suítes (31 testes: unitários, SQLite real e E2E)
```

---

## 3. Decisões de Engenharia e Por Que Cada Uma Foi Tomada (ADRs)

### ADR-01 — Arquitetura Zero-Server (Firebase + SQLite Local) em vez de Servidor Próprio + Redis
- **Contexto:** Inicialmente avaliou-se um backend Dockerizado (Fastify + PostgreSQL + Redis). Contudo, para um aplicativo mobile gerido com equipe enxuta, manter servidores 24/7, containers, Redis, backups e certificados gera custo operacional e superfície de falha desnecessários.
- **Decisão:** Eliminar servidor próprio e Redis; operar 100% com **SQLite local no aparelho** + **Firebase (Auth + Firestore)**.
- **Por quê:** Zero infraestrutura para administrar, escala automática no Firebase, autenticação federada nativa e custo previsível próximo de zero no início.
- **Trade-off aceito:** Consultas analíticas muito pesadas ficam agregadas no cliente/SQLite local (o que, para rebanhos de dezenas a milhares de animais no aparelho, é instantâneo e funciona offline).

### ADR-02 — Estratégia Offline-First com SQLite WAL + `sync_outbox` Transacional ("Zero Perda de Dados")
- **Contexto:** Fazendas, pastos e currais frequentemente têm sinal 4G instável ou inexistente. Gravações diretas em rede perdem lançamentos de manejo e travam a operação no tronco.
- **Decisão:** Em `src/offline/`, toda mutação grava primeiro no **SQLite local** com `PRAGMA journal_mode = WAL` e `PRAGMA synchronous = FULL`, inserindo na mesma transação atômica o registro na tabela local (`sync_status = 'PENDING'`) e o evento imutável na fila `sync_outbox` com `mutation_id` (UUID v4).
- **Por quê:**
  1. Resiste a fechamento forçado do app ou bateria acabando;
  2. Só remove um item da `sync_outbox` após confirmação explícita do Firestore (`setDoc(..., { merge: true })` com `lastMutationId` — idempotente contra quedas no meio do envio);
  3. O *pull* do Firestore **nunca sobrescreve** um registro que ainda tenha edição `PENDING` na fila;
  4. `canSafelySignOut` impede logout destrutivo enquanto houver alterações pendentes.

### ADR-03 — Versionamento Explícito de Banco de Dados (SQLite `v1→v5` + Firestore `schemaVersion`)
- **Contexto:** Evoluir schemas mobile sem versionamento causa crashes em dispositivos com dados antigos no aparelho.
- **Decisão:** Criar tabela `local_migrations` em `src/offline/migrations.ts` aplicando migrations imutáveis e transacionais em sequência (`v1` base, `v2` multi-espécies, `v3` gestão/SISBOV/custos, `v4` estoque/protocolos, `v5` mapa/mortes/nutrição/mídia/GPS), somado a `schemaVersion` + `version` monotônico nos documentos do Firestore e `firestore.rules` versionadas no Git.
- **Por quê:** Atualizações do app evoluem o banco do usuário com segurança, sem perda de histórico e com rastreabilidade total no Git.

### ADR-04 — Domínio Multi-Espécies e Isolamento Zootécnico (Sexo e Óbitos)
- **Contexto:** O sistema original assumia apenas bovinos (e errava a gestação para 190 dias), misturava machos nas taxas reprodutivas e deixava o usuário sujeito a divisão por zero (`NaN%`).
- **Decisão:** Centralizar o catálogo zootécnico em `src/domain/species.ts` e `functions/app.js` (*Bovino 285d, Bubalino 310d, Equino 340d, Suíno 114d, Ovino 150d, Caprino 150d, Outro configurável*), zerar automaticamente `cio`/`prenha` para machos (`sexo === 'M'`) e filtrar animais com `status === 'obito'` das contagens ativas, taxa de lotação e valoração do rebanho (preservando-os no histórico de mortes).
- **Por quê:** Garante precisão zootécnica e financeira real para propriedades diversificadas.

### ADR-05 — Autenticação OAuth 2.0 (Google e Facebook) Padrão RFC 8252 + Anti-CSRF
- **Contexto:** Produtores rurais preferem entrar com 1 toque usando conta Google ou Facebook no celular.
- **Decisão:** Implementar `src/auth/oauth2.ts` com fluxo duplo:
  - **Android/iOS:** `expo-web-browser` (Chrome Custom Tabs / ASWebAuthenticationSession) + `state` aleatório (proteção anti-CSRF) + `nonce` (OIDC) → `signInWithCredential` no Firebase Auth;
  - **Web:** `signInWithPopup` nativo do Firebase Auth.
- **Por quê:** Evita WebViews inseguras (bloqueadas pelo Google), previne ataques CSRF/replay, reaproveita pacotes já presentes no projeto (`expo-web-browser` e `expo-linking`) e unifica todas as identidades sob o mesmo `uid` do Firebase.

### ADR-06 — Design System Agritech + Paginação Incremental + Lazy Loading de Abas
- **Contexto:** O front-end anterior usava listas sem paginação, cards genéricos com chaves JSON cruas (`dataNacimento`), sem busca/filtros e montava todas as abas de uma vez.
- **Decisão:** Criar tokens de design de alto contraste para leitura sob luz solar (`styles/theme.js`), cards memoizados dedicados por entidade, hook `hooks/usePagination.js` + `FlatList` virtualizada (`initialNumToRender={8}`, `windowSize={5}`, `removeClippedSubviews`), skeletons pulsantes, micro-interações táteis (`AnimatedPressable` + `expo-haptics`) e `TabView` com `lazy={true}` + `lazyPreloadDistance={0}`.
- **Por quê:** Mantém o app fluido mesmo com centenas/milhares de animais em celulares intermediários usados no campo.

### ADR-07 — Integração Agnóstica de Hardware de Campo (RFID, Brincos, Balanças) e Voz (BOS)
- **Contexto:** No mercado agro existem dezenas de fabricantes (Allflex, Tru-Test, AnimallTAG, Gallagher, Coimma, Toledo, Beckhäuser). Acoplar o app a 1 único SDK proprietário gera lock-in.
- **Decisão:** Criar parsers agnósticos em `src/hardware/fieldHardware.ts` para protocolos universais (ISO 11784/11785 15 dígitos, SISBOV `105`/`076`, frames seriais `ST,GS,+00485.5kg` / `US,NT`), operando nativamente via **Bluetooth HID (Keyboard Wedge)** hoje + UUIDs GATT BLE prontos para `react-native-ble-plx`, e um parser de linguagem natural em português (**BOS**) que aproveita o ditado nativo do teclado Android/iOS (funciona inclusive offline nos aparelhos modernos!).
- **Por quê:** Compatibilidade imediata com equipamentos já existentes nas fazendas sem exigir hardware proprietário.

### ADR-08 — Qualidade por Pirâmide de Testes + Validação de Bundle Real (Hermes)
- **Decisão:** Estruturar 8 suítes automatizadas cobrindo regras puras, paginação, OAuth2, hardware, SQLite real (`node:sqlite` rodando migrations `v1→v5`), jornada E2E com renderização real das telas + exportação de produção (`npx expo export --platform android`).
- **Por quê:** Permite evoluir o software com segurança contínua e capturou bugs reais antes da produção (como o subpath interno do `@firebase/auth/dist/rn/index.js` em SSR Web e a regex do comando BOS).

---

## 4. Matriz de Requisitos Cumpridos

### 4.1 Requisitos Funcionais

| Requisito Solicitado | Módulo / Arquivo Principal | Status | Coberto por Teste |
| :--- | :--- | :---: | :---: |
| Autenticação E-mail/Senha + Recuperação | `contexts/AuthContext.js`, `app/login/index.jsx` | ✅ | Sim |
| **OAuth 2.0 (Google e Facebook)** | `src/auth/oauth2.ts`, `contexts/AuthContext.js`, `app/login/index.jsx` | ✅ | `oauth2.test.ts` |
| Gestão de múltiplas fazendas sem perda de dados | `app/index.jsx`, `components/routes/ListRoute.jsx` | ✅ | `e2e-full-journey.test.jsx` |
| **Criação e reprodução multi-espécies** | `src/domain/species.ts`, `functions/app.js`, `AnimalModal.jsx`, `app/inseminacao/[id].jsx` | ✅ | `reproduction-rules.test.js` |
| Listagem completa do rebanho com filtros combinados | `components/routes/ListRoute.jsx`, `SearchFilterBar.jsx` | ✅ | `pagination.test.jsx` |
| Controle de movimentações internas dentro da fazenda | `components/routes/MovementsRoute.jsx`, `ListRoute.jsx` | ✅ | `e2e-full-journey.test.jsx` |
| Indicadores de desenvolvimento da **fase de cria** | `functions/livestock.js`, `components/routes/MetricsRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| Indicadores de desempenho de **recria e engorda (GMD)** | `functions/livestock.js`, `components/routes/MetricsRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| **Emissão de Anexos SISBOV** (VII, VIII e IX em Texto/CSV) | `functions/livestock.js`, `components/routes/ReportsRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| **Mapa Gerencial da `@`** (valor do rebanho em tempo real) | `functions/livestock.js`, `components/routes/ManagerialRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| Indicadores pecuários (`@`, custo operacional, `@/ha/ano`, custo unitário) | `functions/livestock.js`, `components/routes/ManagerialRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| **Relatórios operacionais customizáveis** ("do seu jeito") | `functions/livestock.js`, `components/routes/ReportsRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| **Relatórios e análise reprodutiva** (taxas, partos 30/60/90d, reprodutores) | `functions/livestock.js`, `components/routes/MetricsRoute.jsx` | ✅ | `livestock-analytics.test.js` |
| **Saída automática de medicamentos e estoque reprodutivo** | `functions/inventoryProtocols.js`, `InventoryProtocolsRoute.jsx`, `app/inseminacao/[id].jsx` | ✅ | `inventory-protocols-hardware.test.ts` |
| **Registro e execução de protocolos reprodutivos** | `functions/inventoryProtocols.js`, `InventoryProtocolsRoute.jsx` | ✅ | `inventory-protocols-hardware.test.ts` |
| **Integração RFID, leitores de brincos e balanças eletrônicas** | `src/hardware/fieldHardware.ts`, `InventoryProtocolsRoute.jsx` | ✅ | `inventory-protocols-hardware.test.ts` |
| **Registro por voz com o BOS** | `functions/fieldOperations.js`, `FieldMapRoute.jsx` | ✅ | `field-operations-bos.test.ts` |
| **Lançar Nascimento** (fluxo ultrarrápido + GPS) | `components/routes/FieldMapRoute.jsx` | ✅ | `e2e-full-journey.test.jsx` |
| **Lançar Morte + Histórico Completo de Mortes** | `components/routes/FieldMapRoute.jsx` | ✅ | `field-operations-bos.test.ts` |
| **Lançar Nutrição diretamente pelo mapa** | `components/routes/FieldMapRoute.jsx` | ✅ | `field-operations-bos.test.ts` |
| **Consulta de animal com Evolução de Peso (`LineChart`)** | `components/AnimalDetailModal.jsx`, `functions/fieldOperations.js` | ✅ | `field-operations-bos.test.ts` |
| **Movimentação de rebanho no mapa + Taxa de Lotação (`UA/ha`)** | `components/routes/FieldMapRoute.jsx`, `functions/fieldOperations.js` | ✅ | `field-operations-bos.test.ts` |
| **Observações com foto, áudio e registros georreferenciados** | `src/field/geoAndMedia.ts`, `FieldMapRoute.jsx` | ✅ | `field-operations-bos.test.ts` |

### 4.2 Requisitos Não-Funcionais

| Requisito | Como foi atendido | Status |
| :--- | :--- | :---: |
| **Offline-First "Zero Perda"** | SQLite `WAL + FULL`, `sync_outbox` atômica, idempotência e trava de logout (`src/offline/`) | ✅ Motor pronto e testado (requer `npx expo install expo-sqlite` para ativar nas telas nativas) |
| **Versionamento do Banco** | Migrations SQLite `v1→v5` + `schemaVersion` + `firestore.rules` e `firestore.indexes.json` no Git | ✅ |
| **Performance / Paginação / Lazy Loading** | `usePagination`, `FlatList` virtualizada, `React.memo`, `TabView lazy`, `SkeletonList` | ✅ |
| **Compatibilidade Android & iOS** | Expo 52, `Platform.OS` guards, `KeyboardAvoidingView`, modais responsivos, bundle Hermes validado | ✅ |
| **Segurança de Dados** | `firestore.rules` com isolamento por UID, validação de tipos/tamanhos, OAuth2 `state` anti-CSRF, `.env` | ✅ |

---

## 5. Auditoria de Conformidade com a LGPD (Lei nº 13.709/2018)

### 5.1 Veredito Geral de Conformidade

> **Status Atual:** ✅ **TECNICAMENTE ADEQUADO À LGPD** *(pendente apenas providências organizacionais/jurídicas externas ao código, como publicação da URL pública da Política de Privacidade nas lojas e nomeação formal do DPO da empresa)*  
> **Resumo:** Todas as adequações técnicas obrigatórias da LGPD (Lei nº 13.709/2018) foram implementadas no aplicativo e nas regras do Firestore (`src/privacy/lgpd.ts`, `app/privacy/index.jsx`, `app/login/index.jsx`, `contexts/AuthContext.js` e `firestore.rules`).

### 5.2 Inventário de Dados Pessoais Tratados (ROPA Simplificado — Art. 37)

| Dado Pessoal | Sensível (Art. 5º, II)? | Finalidade | Base Legal Sugerida (Art. 7º) | Armazenamento | Operadores / Terceiros |
| :--- | :---: | :--- | :--- | :--- | :--- |
| Nome, E-mail e UID do usuário | Não | Autenticação, identificação da conta e suporte | Execução de contrato (Art. 7º, V) | Firebase Auth, Firestore (`users/{uid}`), AsyncStorage | Google LLC (Firebase), Meta (se login Facebook) |
| Nome, telefone, e-mail e endereço do proprietário da fazenda | Não | Cadastro da propriedade, emissão SISBOV e atalhos WhatsApp/E-mail | Execução de contrato (Art. 7º, V) / Cumprimento de obrigação regulatória SISBOV (Art. 7º, II) | Firestore + SQLite local | Google LLC (Firebase) |
| **Geolocalização precisa (GPS `lat`/`lng`)** | Não (mas alto risco de privacidade) | Georreferenciar nascimentos, mortes, nutrição e movimentações | **Consentimento específico** (Art. 7º, I) via permissão do SO | Firestore + SQLite local | Google LLC (Firebase) |
| **Fotos e Áudios de campo** | **Pode conter dado sensível/biométrico** (rosto/voz humana incidental) | Registro de ocorrências veterinárias/manejo | **Consentimento específico** (Art. 7º, I) via permissão do SO | Armazenamento local do aparelho (URI) | Dispositivo do usuário (e Cloud Storage caso sincronizado) |
| **Voz ditada (BOS)** | Pode envolver processamento de voz pelo SO | Transcrição para comandos rápidos de curral | Consentimento (Art. 7º, I) | Processado pelo teclado nativo (Android/iOS) | Google / Apple (serviço de ditado do SO) |

### 5.3 O que o Software JÁ Atende na LGPD (✅)

1. **Segurança e Prevenção de Acesso Não Autorizado (Art. 46):**
   - `firestore.rules` exige autenticação e isola rigorosamente os dados por usuário (`request.auth != null && request.auth.uid == uid`), com *default-deny* global e allowlist de campos (`hasOnly`).
   - OAuth 2.0 protegido com `state` (anti-CSRF) e `nonce`.
   - Criptografia em trânsito (HTTPS/TLS) e em repouso na infraestrutura Google Cloud/Firebase.
2. **Minimização e Necessidade (Art. 6º, III):**
   - Nenhum SDK de publicidade, fingerprinting ou venda de dados para terceiros foi incluído.
3. **Permissões Granulares sob Demanda (Art. 8º):**
   - GPS, Câmera e Microfone só solicitam permissão no momento exato em que o usuário aciona a funcionalidade.
4. **Portabilidade Parcial dos Dados Operacionais (Art. 18, V):**
   - O usuário já consegue exportar inventário e relatórios completos em CSV/Texto pela aba `Relatórios`.

### 5.4 Adequações LGPD Implementadas e Checklist Organizacional Final

| Status | Artigo LGPD | Requisito | Implementação no Código / Ação |
| :---: | :--- | :--- | :--- |
| ✅ **Implementado** | **Art. 7º, I; Art. 8º; Art. 9º** | **Política de Privacidade + Aceite Versionado** | Tela/modal completo em `src/privacy/lgpd.ts` (`v1.0.0`), checkbox obrigatório no cadastro (`app/login/index.jsx`) e gravação de `privacyPolicyVersion` + `consentAcceptedAt` no Firestore (`users/{uid}`). |
| ✅ **Implementado** | **Art. 18, VI** | **Direito ao Esquecimento (Exclusão Definitiva de Conta e Dados)** | `deleteAccountAndAllData()` em `contexts/AuthContext.js` + botão em `/privacy` (`app/privacy/index.jsx`) + `allow delete: if isOwner(uid)` em `firestore.rules`: purga subcoleções, `users/{uid}`, `AsyncStorage`, `farmcare_offline.db` e conta no Firebase Auth. |
| ✅ **Implementado** | **Art. 18, II e V** | **Portabilidade Completa dos Dados Pessoais (JSON)** | `exportMyPersonalData()` + `buildUserPortabilityExportJson()` exporta todos os dados do titular em JSON legível por máquina via `Share` em `/privacy`. |
| ✅ **Implementado** | **Art. 33 e Art. 39** | **Declaração de Transferência Internacional (Google / Meta)** | Declarada explicitamente na Seção 4 da Política de Privacidade dentro do app (`PRIVACY_POLICY_SECTIONS`). |
| ✅ **Implementado** | **Art. 41 e Art. 19** | **Canal do Encarregado (DPO) no App** | Exibido em `/privacy` (`getDpoContact()` via `EXPO_PUBLIC_DPO_EMAIL`) com botão de contato direto e SLA de 15 dias. |
| ✅ **Implementado** | **Art. 46** | **Aviso sobre Terceiros em Fotos/Áudios** | Aviso exibido diretamente no modal de captura de observações com foto/áudio em `FieldMapRoute.jsx` e na Seção 3 da Política. |
| 📋 **Ação Externa** | **Art. 15, 16, 41 e Lojas** | **Governança Jurídica & Infra Firebase** | (1) Ativar Firestore TTL Policy no campo `purgeAt` no Console do Firebase; (2) Hospedar a Política de Privacidade em uma URL HTTPS pública para cadastrar na Google Play / App Store; (3) Formalizar o DPO real em `EXPO_PUBLIC_DPO_EMAIL`. |

---

## 6. Guia Rápido de Ativação em Produção

1. **Variáveis de ambiente:** copie `.env.example` para `.env` e preencha as chaves `EXPO_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_GOOGLE_*` e `EXPO_PUBLIC_FACEBOOK_APP_ID`.
2. **Pacotes nativos opcionais (Offline SQLite + GPS + Câmera + Áudio):**
   ```bash
   npx expo install expo-sqlite @react-native-community/netinfo expo-location expo-image-picker expo-av expo-secure-store
   ```
3. **Deploy das regras e provedores no Firebase:**
   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,auth
   ```
4. **Validação contínua antes de cada release:**
   ```bash
   npx jest --watchAll=false --runInBand
   npx tsc --noEmit
   npx expo export --platform android
   ```
