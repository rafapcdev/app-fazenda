# Análise Arquitetural — FarmCare (`app-fazenda`)

> **Papel:** Arquitetura de Software  
> **Escopo:** Auditoria técnica completa do código-fonte, modelagem de dados, segurança, UX, infraestrutura e roadmap de evolução.  
> **Stack Atual:** React Native `0.76.9` • Expo SDK `52` (New Architecture) • Expo Router `v4` • Firebase JS SDK `v11` (Auth + Firestore)

---

## 1. Resumo Executivo

O **FarmCare (`app-fazenda`)** é um aplicativo mobile multiplataforma voltado para gestão pecuária (cadastro de fazendas, controle de animais, registro de inseminações, métricas reprodutivas e gráficos). Como **MVP/protótipo funcional**, ele valida bem a proposta de valor com uma stack moderna e código enxuto (~25 arquivos fonte).

Entretanto, sob a ótica de **arquitetura de produção**, o software apresenta **riscos críticos** que impedem sua adoção segura em campo hoje — destacando-se:
1. **Bug destrutivo de perda de dados** ao editar um animal (sobrescreve o array global de animais no Firestore e apaga animais de todas as outras fazendas).
2. **Anti-pattern de documento único no Firestore** (`users/{uid}`), sujeito ao limite rígido de **1 MiB**, condições de corrida (*lost updates*) e impossibilidade de colaboração multiusuário.
3. **Ausência de estratégia Offline-First**, fator crítico para uso em pastos e currais com conectividade rural intermitente.
4. **Inconsistências de domínio pecuário** (estimativa de parto calculada em 190 dias em vez de ~285 dias para bovinos; inversão das fórmulas de taxa de prenhez e taxa de concepção; divisão por zero gerando `NaN%`).
5. **Falta de camadas arquiteturais, tipagem estática (TypeScript), testes automatizados e regras de segurança versionadas (`firestore.rules`)**.

Como a base de código ainda é pequena e limpa de navegar, este é o **momento ideal** para realizar a reestruturação antes de expandir funcionalidades.

### Scorecard de Maturidade Atual

| Dimensão | Nota (0–5) | Situação Atual |
| :--- | :---: | :--- |
| **Stack & Ferramental Base** | ⭐⭐⭐⭐ (4/5) | Expo 52 + Expo Router v4 + EAS Build bem encaminhados. |
| **Arquitetura de Código** | ⭐⭐ (2/5) | Telas acopladas diretamente ao Firestore; sem camada de serviços/domínio. |
| **Modelagem de Dados & Escala** | ⭐ (1/5) | Tudo em 1 documento (`users/{uid}`), limite de 1 MiB, risco de perda de dados. |
| **Confiabilidade & Qualidade** | ⭐ (1/5) | Bugs críticos em produção, JS sem TS, 0 testes automatizados. |
| **Segurança & Governança** | ⭐ (1/5) | Sem `firestore.rules` no repo, config hardcoded, sem confirmação em deleções. |
| **Prontidão para o Campo (Offline)** | ⭐ (1/5) | 100% dependente de internet ativa para leitura e escrita. |
| **UX & Domínio Pecuário** | ⭐⭐ (2/5) | Visual agradável e integração WhatsApp/Email, mas erros zootécnicos e UX frágil. |

---

## 2. Visão Arquitetural: Atual (*As-Is*) vs. Proposta (*To-Be*)

### 2.1 Arquitetura Atual (*As-Is*)

Atualmente, os componentes de tela fazem tudo: controle de estado, validação, formatação de data, regras de negócio, exibição de alertas e chamadas diretas ao Firestore sobre um único documento monolítico.

```mermaid
flowchart TD
    UI["Telas e Rotas (app/ + components/routes/)"]
    AUTH["AuthContext (Firebase Auth + AsyncStorage)"]
    UTILS["functions/app.js + Alert.js"]
    FS[("Firestore: users/{uid}\n[fazendas[], animais[inseminacao[]]]")]

    UI --> AUTH
    UI --> UTILS
    UI -->|"getDoc / updateDoc direto (array inteiro)"| FS
```

### 2.2 Arquitetura Alvo (*To-Be*)

Separação clara de responsabilidades com camadas bem definidas, cache/sincronização offline e modelagem relacional/hierárquica via subcoleções no Firestore.

```mermaid
flowchart LR
    subgraph Presentation["Camada de Apresentação (UI)"]
        Screens["Telas (Expo Router)"]
        Components["Componentes Puros + Forms (RHF + Zod)"]
    end

    subgraph Application["Camada de Aplicação / Estado"]
        Hooks["Custom Hooks (TanStack Query / Zustand)"]
        UseCases["Serviços & Casos de Uso"]
    end

    subgraph Domain["Camada de Domínio (Pura & Testável)"]
        Entities["Entidades & Tipos (TypeScript)"]
        Rules["Regras Zootécnicas (Gestação, Taxas, Validações)"]
    end

    subgraph Infra["Camada de Infraestrutura"]
        Repos["Repositórios Firestore / Local DB"]
        Offline["Cache Local + Fila de Sincronização Offline"]
        Firebase[("Firebase Auth + Firestore Subcollections + Security Rules")]
    end

    Screens --> Components
    Screens --> Hooks
    Hooks --> UseCases
    UseCases --> Rules
    UseCases --> Entities
    UseCases --> Repos
    Repos --> Offline
    Offline <--> Firebase
```

---

## 3. Prós (Pontos Fortes Hoje)

Apesar das dívidas técnicas, o projeto possui virtudes concretas que devem ser preservadas:

1. **Stack Moderna e Bem Escolhida:** Uso de React Native `0.76.9` com Expo SDK `52`, New Architecture habilitada (`"newArchEnabled": true`), Expo Router `v4` (roteamento baseado em arquivos) e perfis de build já configurados no `eas.json` (`development`, `preview`, `production`).
2. **Proposta de Valor Clara e Aderente ao Nicho:** Fluxo lógico direto ao ponto para o produtor rural: *Login → Fazendas → Rebanho (Lista / Métricas / Gráficos) → Histórico de Inseminação*.
3. **Persistência de Sessão Implementada:** `firebase/firebaseConfig.js` e `contexts/AuthContext.js` configuram corretamente a persistência de autenticação via `AsyncStorage`, evitando que o usuário precise fazer login a cada abertura do app.
4. **Integrações Práticas para o Agronegócio Brasileiro:** Botões de contato direto via **WhatsApp** (`openWhatsApp`) e **E-mail** (`sendEmail`) nos cards de fazendas agregam utilidade real no dia a dia comercial/operacional.
5. **Identidade Visual Coesa e Primitivas Reutilizáveis:** Paleta de cores temática rural consistente (`styles/app.js`) e componentes base reutilizáveis (`RenderInput` com `forwardRef`, `CustomButton`, `CustomModal`, `FloatButton`, `DatePickerToggle`).
6. **Uso de Lista Virtualizada (`FlatList`):** `components/Cards.jsx` já utiliza `FlatList` em vez de `.map()` dentro de `ScrollView`, o que é uma boa fundação para performance de listas longas.
7. **Baixa Complexidade Atual (~25 arquivos):** Código pequeno e legível, o que reduz drasticamente o custo de refatoração neste estágio.

---

## 4. Contras, Riscos e Dívidas Técnicas

Os problemas identificados foram auditados arquivo por arquivo e classificados por severidade:
- 🔴 **P0 (Crítico):** Perda de dados, crashes ou falhas graves de segurança/domínio. Corrigir imediatamente.
- 🟠 **P1 (Alto):** Gargalos estruturais de escala, arquitetura e uso real em campo.
- 🟡 **P2 (Médio):** Qualidade de código, manutenibilidade, UX e dívida técnica.
- 🔵 **P3 (Baixo):** Polimento, limpeza de dependências e alinhamento documental.

---

### 4.1 Bugs Críticos de Dados, Runtime e Domínio (🔴 P0)

| # | Problema | Evidência no Código | Impacto |
| :-: | :--- | :--- | :--- |
| **1** | **Editar um animal APAGA todos os animais das demais fazendas** | `components/routes/ListRoute.jsx:114-118` | `updatedAnimals` é derivado de `filteredAnimals` (apenas a fazenda atual), mas `updateDoc(userDoc, { animais: updatedAnimals })` sobrescreve o array global de animais do usuário no Firestore. **Perda irreversível de dados.** |
| **2** | **Cálculo incorreto de previsão de parto bovino (190 dias)** | `functions/app.js:234-241` | `getBirthEstimate` soma `190` dias (~6,3 meses). A gestação bovina dura em média **283 a 285 dias** (~9 meses e 10 dias; até ~290–292 dias em zebuínos como Nelore). Gera planejamento reprodutivo errado para o pecuarista. |
| **3** | **Divisão por zero (`NaN%` / `Infinity%`) e taxas zootécnicas invertidas** | `components/routes/MetricsRoute.jsx:38-46` | Se `inseminacao === 0`, `toPercentage(prenha, inseminacao)` exibe `NaN%` ou `Infinity%`. Além disso, **Taxa de Concepção** (`prenhes / inseminadas`) e **Taxa de Prenhez** (`prenhes / total aptas`) estão trocadas. |
| **4** | **Rota de login com `I` maiúsculo quebra builds em Linux/EAS** | `app/login/Index.jsx` vs `AuthWrapper.jsx:14` | Expo Router exige `index.jsx` em minúsculo. No Windows/macOS funciona por sistema de arquivos *case-insensitive*, mas pode falhar em ambientes Linux (CI/EAS Build). |
| **5** | **Exclusão destrutiva em cascata com 1 toque (sem confirmação)** | `app/index.jsx:172-195`, `components/routes/ListRoute.jsx:131-138`, `app/inseminacao/[id].jsx:149-172` | Um toque acidental na lixeira apaga permanentemente uma fazenda inteira e todos os seus animais sem modal de confirmação (`Alert.alert` com Confirmar/Cancelar). |
| **6** | **Crashes por referências nulas e import ausente** | `app/animals/[id].jsx:60,90`, `app/inseminacao/[id].jsx:49,60,64` | `user.uid` acessado sem guarda de nulidade; `<Text>` usado em `app/animals/[id].jsx:90` sem estar importado; `filteredAnimal.nome` sem *optional chaining*; `setDataLoading(false)` ausente no `catch` de `Inseminacao` (gera loading infinito em erro). |
| **7** | **Corrupção de datas dependente do idioma do celular** | `functions/app.js:143-148,170-180` | Salva datas com `toLocaleDateString()` (que gera `MM/DD/YYYY` em celulares em inglês), mas lê sempre assumindo `DD/MM/YYYY` (`split("/")`). Datas devem ser armazenadas em ISO-8601 (`YYYY-MM-DD`) ou Firestore `Timestamp`. |
| **8** | **Validação de e-mail rejeita `.com.br`, `.org`, `.net`, `.agro.br`** | `functions/app.js:11,114` | `!email.endsWith(".com")` bloqueia e-mails brasileiros extremamente comuns (ex.: `fazenda@dominio.com.br`). |
| **9** | **Redefinição de senha sempre reporta sucesso mesmo falhando** | `contexts/AuthContext.js:58-66`, `app/login/Index.jsx:111-124` | `resetPassword` captura o erro no `catch` e não relança (`throw error`), fazendo a tela sempre exibir *"E-mail de redefinição enviado!"*. |
| **10** | **Valores `false` e `0` nunca são exibidos nos Cards** | `components/Cards.jsx:60,75` | `if (!val || val == "") return null` descarta `false` e `0`, tornando a renderização `"Não"` para `cio: false` / `prenha: false` código morto. |

---

### 4.2 Modelagem de Dados & Escalabilidade (🟠 P1)

- **Anti-pattern de Documento Único no Firestore (`users/{uid}`):**
  - Todas as fazendas, todos os animais e todo o histórico de inseminações vivem em um único documento JSON (`app/index.jsx:58-65`).
  - **Limite rígido de 1 MiB por documento no Firestore:** Ao escalar para centenas/milhares de animais com histórico de vacinas, pesagens e inseminações, o documento atingirá o teto e o Firestore passará a **rejeitar toda e qualquer escrita**.
  - **Condições de corrida (*Lost Updates*):** Como cada atualização lê o array inteiro e grava o array inteiro de volta (`updateDoc(userDoc, { animais: ... })`), dois dispositivos editando simultaneamente sobrescrevem o trabalho um do outro.
  - **Custo e Banda Desperdiçados:** Para exibir os 10 animais de uma fazenda (ou editar 1 inseminação), o app baixa e trafega **todos os dados de todas as fazendas** do usuário.
  - **Impossibilidade de Queries no Servidor:** Não há paginação (`limit` + `startAfter`), filtros por status (`where("prenha", "==", true)`), ordenação ou índices compostos.
  - **Bloqueio de Multiusuário / Equipes:** Uma fazenda real envolve proprietário, gerente, veterinário e vaqueiros. Atrelar a fazenda dentro de `users/{uid}` impede compartilhamento e controle de acesso por papel (RBAC).

---

### 4.3 Arquitetura de Código, Estado e Offline-First (🟠 P1)

- **Ausência de Funcionamento Offline-First:**
  - O domínio do software é **pecuária em campo** (pastos, currais, zonas rurais com 3G/4G instável ou inexistente).
  - O app usa `firebase` (Web JS SDK) com `getFirestore(app)`, que em React Native **não possui persistência offline em disco habilitada por padrão** (diferente do SDK nativo `@react-native-firebase/firestore` ou bancos locais sincronizáveis como WatermelonDB / PowerSync / Expo SQLite). Sem internet, o app trava no loading ou falha nas operações.
- **Acoplamento Forte (God Components):**
  - Telas (`app/index.jsx`, `app/animals/[id].jsx`, `app/inseminacao/[id].jsx`, `components/routes/ListRoute.jsx`, `app/login/Index.jsx`) concentram UI, validação, transformação de dados e chamadas diretas ao SDK do Firestore.
  - Dificulta testes unitários, troca de backend e reuso de lógica.
- **Leituras Duplicadas e Gerenciamento de Estado Inconsistente:**
  - `app/animals/[id].jsx:24-49` dispara `fetchData()` no `useFocusEffect` e também no `useEffect([farmName])` (que reexecuta assim que `farmName` muda de `""` para o nome real), gerando leituras duplicadas no Firestore.
  - `app/index.jsx:172-195` não atualiza o estado local `animals` após deletar uma fazenda.
  - `app/login/Index.jsx` compartilha os mesmos estados `email` e `password` entre Login, Modal de Cadastro e Modal de Recuperação de Senha.
- **TypeScript Configurado, Mas Não Utilizado:**
  - `tsconfig.json` define `"strict": true` e `app.json` habilita `"typedRoutes": true`, porém **100% dos arquivos são `.js`/`.jsx`**. Bugs como `dataNacimento` (erro de grafia persistido no banco), `<Text>` não importado, `onRequestClose` não invocado (`CustomModal.jsx:12`) e `contentContainerStyle` inválido em `View` (`app/login/Index.jsx:128`) seriam eliminados em tempo de compilação com TypeScript.

---

### 4.4 Segurança, DevOps e Higiene de Repositório (🟠 P1 / 🟡 P2)

- **Ausência de `firestore.rules` e `firebase.json` no Repositório:** Não há infraestrutura como código (IaC) para validar ou auditar as regras de segurança do Firestore. Se o banco estiver em modo de teste ou com regras permissivas, dados de todos os produtores ficam expostos.
- **Credenciais Hardcoded sem Separação de Ambientes:** `firebase/firebaseConfig.js` contém a configuração fixa de produção diretamente no código (e o `README.md` cita um `firebaseConfig.example.js` inexistente). Falta uso de variáveis de ambiente (`EXPO_PUBLIC_FIREBASE_*`) para separar `dev`, `staging` e `prod`.
- **Binário de 95 MB Versionado no Git (`farmCare.apk`):** O arquivo `farmCare.apk` (~94,8 MB) está rastreado no Git, inchando o histórico e lentificando clones/pushes. Artefatos de build devem ficar no `.gitignore` e ser distribuídos via **EAS Build** ou **GitHub Releases**.
- **Conflito e Inchaço de Dependências (`package.json`):**
  - Instala **dois SDKs do Firebase ao mesmo tempo**: `firebase` (Web JS v11) e `@react-native-firebase/app` + `@react-native-firebase/auth` (nativo v21, nunca importados).
  - Usa import interno frágil: `@firebase/auth/dist/rn/index.js`, que pode quebrar em qualquer atualização minor do Firebase.
  - Pacotes aparentemente não utilizados no código: `@react-navigation/bottom-tabs`, `expo-blur`, `expo-constants`, `expo-font`, `expo-haptics`, `expo-symbols`, `expo-system-ui`, `expo-web-browser`, `react-native-reanimated`, `react-native-webview`, `react-native-vector-icons` (redundante com `@expo/vector-icons`).
- **Zero Testes Automatizados, Linting ou CI/CD:** `jest` e `jest-expo` estão instalados, mas não há um único arquivo de teste, nenhuma configuração explícita de ESLint/Prettier, nenhum workflow de GitHub Actions e nenhuma ferramenta de monitoramento de erros em produção (Sentry / Firebase Crashlytics).
- **Rota de Teste Exposta em Produção:** `app/test/index.jsx` e `app/test/_layout.jsx` continuam no diretório `app/` e entram no bundle final do Expo Router.

---

### 4.5 UX, UI e Bugs Menores (🟡 P2 / 🔵 P3)

1. **Rótulos Técnicos na Interface:** `Cards.jsx:74` imprime o nome cru da propriedade JSON (`dataNacimento:`, `touroUsadoInseminacao:`, `dataConfirmacao:`) em vez de rótulos legíveis em português.
2. **Gráfico de Pizza Semanticamente Inadequado:** `ChartsRoute.jsx` plota `cio`, `prenha` e `inseminacao` em um `PieChart`, mas um mesmo animal pode estar simultaneamente *inseminado* e *prenha* (categorias não mutuamente exclusivas não devem somar fatias de pizza). Além disso, `category.slice(0, 8)` trunca `"inseminacao"` para `"insemina"`.
3. **Modais sem `KeyboardAvoidingView` / `ScrollView`:** Em telas menores ou com teclado aberto, os inputs inferiores e os botões de ação nos modais (`AnimalModal`, `CustomModal`) ficam encobertos ou inacessíveis.
4. **Spinner Quebrado em `ListRoute.jsx:145-149`:** Falta `return` dentro do `if (isSubmting)`, e o `setIsSubmting(false)` não está dentro de um bloco `finally`.
5. **Títulos e Placeholders Inconsistentes:**
   - `app/index.jsx:237` exibe `"Adicionar fazenda"` mesmo em modo de edição.
   - `components/AnimalModal.jsx:27` exibe `"Novo Animal"` mesmo em modo de edição.
   - `app/inseminacao/[id].jsx:207,223,247` usa placeholder `"Data de nascimento"` para data de inseminação/previsão de parto e tem erro de digitação `"Tipo de insimenição"`.
   - `app/login/Index.jsx:171` contém `"Esqueceu a senha? ?"`.
   - `components/DatePickerToggle.jsx:12` possui `style={{backgroundColor:"red"}}` de debug.
6. **Erros Técnicos Expostos ao Usuário:** `AlertMessage("Erro ao fazer login\n" + error.message)` exibe códigos crus do Firebase em inglês (`Firebase: Error (auth/invalid-credential)`) em vez de mensagens amigáveis traduzidas.
7. **Fluxo de Logout Frágil:** `LogoutButton.jsx:26` usa `onPressIn` (dispara ao encostar o dedo, antes mesmo de soltar) e não aguarda `await signOut()`.
8. **Ausência de Busca, Filtros e Pull-to-Refresh:** Com 50+ animais, localizar um animal específico por brinco/nome ou filtrar apenas vacas prenhas/no cio se torna impraticável.
9. **Código Morto e Refs Desconectadas:** `MetricsRoute.jsx:64-74` (função `fetchData` morta), `LoginScreen` (`emailCadastroRef`, `senhaCadastroRef` nunca anexadas), `AnimalModal` (`dataNascimentoRef`, `weightRef` nunca anexadas), `CustomModal.jsx:12` (`onRequestClose` sem `()`).
10. **Desalinhamento README vs. Produto Atual:** O `README.md` descreve brinco, raça, vacinas, medicações, histórico de pesagens e taxa de natalidade, funcionalidades que ainda não existem no código.

---

## 5. Proposta de Melhorias e Arquitetura Alvo

### 5.1 Nova Modelagem de Dados no Firestore (Subcoleções + Multiusuário)

Em vez de um único documento `users/{uid}`, estruturar o banco com coleções raiz e subcoleções normalizadas, permitindo escala ilimitada, queries rápidas, segurança granular e equipes por fazenda:

```mermaid
erDiagram
    USERS ||--o{ FARM_MEMBERS : participa
    FARMS ||--o{ FARM_MEMBERS : possui
    FARMS ||--o{ ANIMALS : contem
    ANIMALS ||--o{ INSEMINATIONS : registra
    ANIMALS ||--o{ WEIGHT_RECORDS : registra
    ANIMALS ||--o{ HEALTH_EVENTS : registra

    USERS {
        string uid PK
        string nome
        string email
        timestamp criadoEm
    }

    FARMS {
        string id PK
        string ownerId FK
        string nome
        string proprietario
        string endereco
        string email
        string telefone
        string[] memberIds
        timestamp criadoEm
        timestamp atualizadoEm
    }

    ANIMALS {
        string id PK
        string brinco
        string nome
        string raca
        string sexo
        string categoria
        string dataNascimento "YYYY-MM-DD"
        number pesoAtualKg
        boolean emCio
        string dataUltimoCio "YYYY-MM-DD"
        boolean prenha
        string dataConfirmacaoPrenhez "YYYY-MM-DD"
        string dataPrevisaoParto "YYYY-MM-DD"
        string obs
        boolean ativo
        timestamp criadoEm
        timestamp atualizadoEm
    }

    INSEMINATIONS {
        string id PK
        string dataInseminacao "YYYY-MM-DD"
        string dataConfirmacao "YYYY-MM-DD"
        string dataPrevisaoParto "YYYY-MM-DD"
        string tipo "Monta | IATF | IA"
        string touro
        string resultado "Pendente | Positivo | Negativo"
        timestamp criadoEm
    }

    WEIGHT_RECORDS {
        string id PK
        number pesoKg
        string data "YYYY-MM-DD"
        string obs
    }

    HEALTH_EVENTS {
        string id PK
        string tipo "Vacina | Medicacao | Vermifugo"
        string produto
        string dataAplicacao "YYYY-MM-DD"
        string proximaDose "YYYY-MM-DD"
    }
```

**Hierarquia de Caminhos no Firestore:**
- `users/{uid}` — Perfil e preferências do usuário.
- `farms/{farmId}` — Metadados da fazenda + mapa `roles: { [uid]: "owner" | "manager" | "vet" | "worker" }`.
- `farms/{farmId}/animals/{animalId}` — Cada animal é um documento independente (sem limite de 1 MiB no rebanho).
- `farms/{farmId}/animals/{animalId}/inseminations/{inseminationId}` — Histórico reprodutivo auditável.
- `farms/{farmId}/animals/{animalId}/weights/{weightId}` — Histórico de pesagens (permite calcular GMD — Ganho Médio Diário).
- `farms/{farmId}/animals/{animalId}/healthEvents/{eventId}` — Controle sanitário (vacinas/medicações).

### 5.2 Segurança no Firestore (`firestore.rules` versionado)

Versionar `firebase.json`, `firestore.rules` e `firestore.indexes.json` no repositório com validação estrita de propriedade/membros:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAuthenticated() {
      return request.auth != null;
    }

    function isFarmMember(farmId) {
      return isAuthenticated() &&
        request.auth.uid in get(/databases/$(database)/documents/farms/$(farmId)).data.memberIds;
    }

    match /users/{uid} {
      allow read, write: if isAuthenticated() && request.auth.uid == uid;
    }

    match /farms/{farmId} {
      allow read: if isAuthenticated() && request.auth.uid in resource.data.memberIds;
      allow create: if isAuthenticated() && request.auth.uid in request.resource.data.memberIds;
      allow update, delete: if isAuthenticated() && resource.data.ownerId == request.auth.uid;

      match /animals/{animalId} {
        allow read, write: if isFarmMember(farmId);

        match /{subcollection}/{docId} {
          allow read, write: if isFarmMember(farmId);
        }
      }
    }
  }
}
```

### 5.3 Nova Estrutura de Diretórios (Clean Architecture Pragmática)

```text
app-fazenda/
├── app/                          # Apenas roteamento e composição de telas (Expo Router)
│   ├── (auth)/                   # Grupo público (login, cadastro, recuperar-senha)
│   └── (app)/                    # Grupo autenticado (fazendas, animais, inseminacao)
├── src/
│   ├── domain/                   # Regras puras de negócio (100% testáveis sem RN/Firebase)
│   │   ├── models/               # Interfaces TypeScript (Farm, Animal, Insemination)
│   │   ├── rules/                # Cálculos zootécnicos (gestação 285d, taxas, GMD)
│   │   └── schemas/              # Validação com Zod (farmSchema, animalSchema)
│   ├── services/                 # Acesso a dados (Repositories Firebase/Offline)
│   │   ├── firebase/             # client.ts (via EXPO_PUBLIC_*), errorMapper.ts
│   │   ├── farmRepository.ts
│   │   ├── animalRepository.ts
│   │   └── inseminationRepository.ts
│   ├── hooks/                    # TanStack Query (useFarms, useAnimals, mutations)
│   ├── contexts/                 # AuthContext tipado
│   ├── components/               # Design System / UI pura (sem imports de Firebase)
│   ├── theme/                    # Design tokens (cores, espaçamentos, tipografia)
│   └── utils/                    # Formatação de data (ISO ↔ pt-BR), telefone, moeda
├── firebase/
│   ├── firestore.rules
│   └── firestore.indexes.json
├── __tests__/                    # Testes unitários (domínio) e integração (componentes)
└── .env.example                  # Template de variáveis de ambiente
```

### 5.4 Estratégia Offline-First (Essencial para Pecuária)

Duas opções arquiteturais recomendadas conforme o estágio do projeto:

1. **Opção A — Curto/Médio Prazo (Menor esforço, alto retorno):**
   - Padronizar no **React Native Firebase SDK nativo** (`@react-native-firebase/app`, `auth`, `firestore`) com Expo Development Builds (já suportado no `eas.json`), removendo o SDK Web `firebase`.
   - O `@react-native-firebase/firestore` habilita **persistência offline em disco nativa (SQLite interno)** por padrão: leituras funcionam sem internet e escritas ficam em fila local, sincronizando automaticamente quando o sinal retornar.
2. **Opção B — Longo Prazo / Escala Enterprise (Rebanhos de milhares de cabeças + BI offline):**
   - **Expo SQLite + PowerSync** ou **WatermelonDB** com sincronização bidirecional para backend (Supabase/PostgreSQL ou Firestore), permitindo consultas SQL locais instantâneas, busca em milissegundos e histórico completo offline.

### 5.5 Stack de Qualidade e Evolução de Produto

- **Qualidade & DX:**
  - Migração incremental para **TypeScript (`strict: true`)**.
  - **React Hook Form + Zod** para formulários tipados, validação consistente e fim dos múltiplos `useState` por campo.
  - **TanStack Query (React Query)** para cache, *optimistic updates*, *pull-to-refresh*, *retry* e estado de loading/erro padronizado.
  - **Jest + React Native Testing Library** focando primeiro em 100% de cobertura nas regras de domínio (`src/domain/rules/` e `schemas/`).
  - **ESLint + Prettier + Husky + GitHub Actions** (rodando `tsc --noEmit`, `lint` e `jest` em todo PR).
  - **Sentry** ou **Firebase Crashlytics** para monitoramento de falhas em campo.
- **Funcionalidades de Alto Valor para o Pecuarista (Produto):**
  - Busca por brinco/nome + filtros rápidos (Prenhas, No Cio, Próximas do Parto, Sem Inseminação).
  - Notificações locais agendadas (`expo-notifications`) para alertas de **previsão de parto**, **retorno de cio (21 dias)** e **confirmação de prenhez (30–45 dias)**.
  - Histórico real de pesagens (com cálculo de **GMD — Ganho Médio Diário**) e calendário sanitário (vacinas/aftosa/brucelose/vermífugos).
  - Exportação de relatórios em **PDF/CSV** para veterinários, contadores e controle de rebanho.
  - Substituição do `PieChart` por **gráfico de barras horizontal / funil reprodutivo** (Total → Detectadas no Cio → Inseminadas → Prenhes).

---

## 6. Roadmap Priorizado de Execução

| Fase | Horizonte | Itens Principais | Esforço | Impacto |
| :--- | :--- | :--- | :---: | :---: |
| **Fase 1: Estabilização (P0)** | Semana 1 | Corrigir bug destrutivo em `ListRoute.jsx:114-118`; corrigir gestação (285 dias) e taxas em `MetricsRoute.jsx` (com proteção contra divisão por zero); corrigir `Cards.jsx` para exibir `false`/`0`; renomear `app/login/Index.jsx` → `index.jsx`; adicionar confirmação em deleções; corrigir validação de e-mail (`.com.br`), datas ISO-8601, `resetPassword` e `app/test/`. | Baixo | 🔴 Crítico |
| **Fase 2: Fundação & Segurança (P1)** | Semanas 2–4 | Migrar modelo Firestore para subcoleções (`farms/{id}/animals/{id}/inseminations/{id}`); versionar `firestore.rules` e `.env`; remover `farmCare.apk` do Git e limpar dependências duplicadas (`@react-native-firebase` vs `firebase`); criar camada de repositórios/serviços e migrar para TypeScript + Zod. | Médio | 🟠 Muito Alto |
| **Fase 3: Campo & Confiabilidade (P1/P2)** | Semanas 5–7 | Implementar suporte **Offline-First** (persistência em disco + indicador de status online/offline); adotar TanStack Query + React Hook Form; busca, filtros e *pull-to-refresh*; corrigir UX de modais (`KeyboardAvoidingView` + `ScrollView`) e rótulos em português; criar suíte de testes unitários + CI no GitHub Actions + Crashlytics/Sentry. | Médio | 🟠 Alto |
| **Fase 4: Evolução de Produto (P2/P3)** | Semanas 8+ | Multiusuário por fazenda (RBAC: dono/gerente/veterinário); histórico de pesagens (GMD) e controle sanitário (vacinas/medicações); alertas push/locais de parto e cio; funil reprodutivo (gráfico de barras); exportação CSV/PDF; suporte a leitura de brinco/QR/NFC. | Alto | 🟢 Diferencial |

---

## 7. Checklist Rápido de Ações Imediatas (Antes do Próximo Deploy)

- [ ] **Corrigir `ListRoute.jsx:114-118`** para nunca sobrescrever animais de outras fazendas.
- [ ] **Adicionar modal de confirmação** antes de deletar fazendas, animais ou inseminações.
- [ ] **Corrigir `getBirthEstimate`** de `190` para `285` dias (preferencialmente configurável por espécie/raça).
- [ ] **Corrigir `MetricsRoute.jsx`** (divisão por zero + nomes corretos de taxa de concepção e taxa de prenhez).
- [ ] **Renomear `app/login/Index.jsx`** para `app/login/index.jsx` e remover `app/test/`.
- [ ] **Corrigir validação de e-mail** para aceitar domínios além de `.com` (como `.com.br`).
- [ ] **Remover `farmCare.apk`** do repositório Git e adicionar `*.apk` / `*.aab` ao `.gitignore`.
- [ ] **Publicar e versionar `firestore.rules`** restringindo leitura/escrita apenas ao usuário autenticado dono dos dados.
