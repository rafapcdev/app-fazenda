# FarmCare Marketplace — Blueprint de Arquitetura Oficial (C# .NET + PostgreSQL)

> **Visão:** Transformar o **FarmCare** em um **Marketplace Integrado (estilo iFood + Mercado Livre)** de **Animais com Prontuário Verificado**, **Derivados Artesanais** (ovos caipiras, mel, queijos, leite) e **Insumos Agro/Pet**, com **retenção e liberação de valores via gateway**, **Passaporte Digital (PDF + SHA-256)**, **moderação assistida** e **Suporte à Moeda Social Mumbuca (Maricá/RJ)**.

---

## 1. Proposta de Valor & Diferencial Competitivo

Enquanto classificados comuns (OLX, redes sociais, grupos de WhatsApp) sofrem com golpes e falta de procedência, o **FarmCare Marketplace** nasce integrado ao sistema de gestão que o criador já usa no dia a dia:

| Pilar | Como funciona no FarmCare Marketplace | Problema que resolve |
| :--- | :--- | :--- |
| **Prontuário na Origem** | O anúncio puxa foto, raça, idade, código EMS/microchip, vacinas e histórico sanitário direto do app do criador. | Elimina anúncios falsos e falta de transparência sanitária. |
| **Recorrência + Ticket Alto** | **Derivados & Insumos** geram compras semanais/mensais (estilo iFood); **Animais Verificados** geram ticket alto (estilo Mercado Livre). | Resolve a baixa frequência de compra de animais vivos. |
| **Retenção por Marcos** | Valores retidos e liberados pelo gateway após confirmação na entrega (PIN/QR) e janela sanitária (48h–7d), conforme contrato do provedor. | Reduz risco de golpes e divergências de entrega. |
| **Passaporte Digital (SHA-256)** | Contrato PDF + Prontuário congelado no servidor (**QuestPDF**) com hash criptográfico + transferência automática de titularidade. | Proteção jurídica bilateral (CDC) e histórico de vida preservado. |
| **Moeda Mumbuca (Maricá/RJ)** | Selo *"Aceita Mumbuca"* no MVP (presencial via Mumbuca Pay) + adapter preparado para convênio digital futuro. | Tração hiperlocal com demanda recorrente e baixíssima concorrência. |

---

## 2. Stack Oficial Definida

| Camada | Tecnologia Oficial | Linguagem | Por que foi escolhida |
| :--- | :--- | :--- | :--- |
| **App Mobile & Web (Criador + Comprador)** | **Expo (React Native) + Expo Router** *(já no projeto)* | TypeScript / JSX | Interface única iOS/Android/Web; criador publica no mercado com 1 toque direto do plantel. |
| **Autenticação Unificada** | **Firebase Auth** *(já ativo em `tcc1-6eed7`)* | JWT / OAuth2 | Login único entre o app de gestão e o Marketplace; API C# valida o JWT via `FirebaseAdmin`. |
| **Gestão Offline da Fazenda** | **Cloud Firestore + SQLite local** *(já no projeto)* | NoSQL / SQL | Continua cuidando do manejo diário offline-first no campo. |
| **Backend do Marketplace (Core Financeiro)** | **C# (.NET 10 LTS ASP.NET Core)** em Docker Linux na VPS ou **Google Cloud Run** | **C#** | Baixo consumo, alta produtividade, suporte longo e componentes maduros para APIs, PostgreSQL e regras financeiras. |
| **Banco do Marketplace & Ledger** | **PostgreSQL 16 + PostGIS** (Cloud SQL / Neon / Supabase) | **SQL (ACID)** | Transações ACID reais para dinheiro/custódia + busca geográfica por distância (km) via PostGIS (`NetTopologySuite`). |
| **Bibliotecas-Chave .NET** | **EF Core + FluentValidation + QuestPDF + Cloud Scheduler** | C# | Persistência, validação, geração de PDF e jobs idempotentes de liberação. Hangfire fica fora do MVP. |
| **Armazenamento de Mídia & Laudos** | **Firebase / Google Cloud Storage** | — | Fotos/vídeos de anúncios (público cacheado) + Laudos CRMV, GTA, NF e Contratos PDF (privado com Signed URLs). |
| **Gateway Split & Custódia** | **Asaas** (MVP) + interface `IPaymentGatewayAdapter` pronta para **Pagar.me** e **Mumbuca** | C# / REST | Subcontas por criador (KYC), Pix + Cartão, split automático sem bitributação e webhooks HMAC. |
| **IA & Moderação** | **Gemini 3.8 Flash / 3.5 Flash-Lite** | C# / TS | Moderação anti-silvestre (IBAMA), comparação visual na entrega e leitura assistida de Laudos CRMV em disputas. |

---

## 3. Arquitetura Geral do Sistema

```mermaid
flowchart TD
    subgraph Clientes ["Clientes (Criador & Comprador)"]
        APP["App FarmCare (Expo Mobile + Web)"]
        WEB["Vitrine Web SEO / Next.js (Fase 2)"]
    end

    subgraph AuthSync ["Identidade & Gestão de Campo (Firebase)"]
        AUTH["Firebase Auth (JWT Único)"]
        FS["Cloud Firestore (Manejo Offline-First / Prontuários)"]
        GCS["Cloud Storage (Fotos, Laudos CRMV, Passaportes PDF)"]
    end

    subgraph MarketplaceCore ["Backend Marketplace (Google Cloud Run — São Paulo)"]
        API["FarmCare.Marketplace.Api (C# .NET 10 LTS)"]
        VAL["SanitaryEligibilityService (Regras + FluentValidation)"]
        PDF["PassportPdfGenerator (QuestPDF + SHA-256)"]
        JOB["EscrowReleaseJob (Cloud Scheduler)"]
        PG["PostgreSQL 16 + PostGIS (Anúncios, Pedidos, Ledger ACID)"]
    end

    subgraph Externos ["Gateways, Moeda Local & IA"]
        ASAAS["Asaas / Pagar.me (Split + Subcontas + Webhooks HMAC)"]
        MUM["Mumbuca Pay (Presencial MVP / Convênio Futuro)"]
        AI["Gemini 3.8 Flash (Moderação IBAMA + Triagem Visual)"]
        BR["ViaCEP / BrasilAPI CNPJ"]
    end

    APP --> AUTH
    APP --> FS
    APP -- "HTTPS + Bearer Firebase JWT" --> API
    WEB -- "HTTPS Público (Leitura)" --> API

    API --> AUTH
    API --> PG
    API --> GCS
    API --> VAL
    API --> PDF
    API --> ASAAS
    API --> AI
    API --> BR
    API -- "Transfere Prontuário Pós-Venda" --> FS

    ASAAS -- "Webhooks Assinados" --> API
    JOB -- "Libera Custódia Pós-Janela (48h/7d)" --> API
    APP -. "Badge & Pagamento Presencial" .-> MUM
```

---

### Decisões técnicas aprovadas (dezembro de 2026)

Esta seção prevalece sobre qualquer trecho anterior conflitante deste blueprint.

### Decisão de plataforma

- Backend: ASP.NET Core em **.NET 10 LTS**, executando em Linux/Docker.
- Arquitetura: **monólito modular**, sem microserviços no MVP.
- Módulos: `Domain`, `Marketplace`, `Payments`, `Documents`, `Infrastructure` e `Jobs`.
- Banco: PostgreSQL com `numeric` para valores monetários e PostGIS somente para consultas geográficas necessárias.
- O .NET 8/9 não deve ser usado em uma implementação nova. O .NET 10 é a versão LTS de referência.

### Operação econômica

O backend deve poder rodar tanto em uma VPS pequena quanto no Cloud Run. No MVP, usar uma única API e um PostgreSQL gerenciado ou local. O Cloud Scheduler chamará o endpoint interno de pedidos vencidos; Hangfire não é necessário inicialmente e só deve ser introduzido se o volume ou a complexidade de jobs justificar seu custo operacional.

### Pagamentos e linguagem jurídica

O FarmCare não deve prometer custódia regulada própria. A retenção, o split, a liquidação e o estorno dependem dos recursos e contratos do gateway escolhido, inicialmente Asaas. A documentação e os termos devem usar “retenção e liberação de valores via gateway” até revisão jurídica específica.

Todo evento de pagamento deve ser idempotente. O ledger é append-only e deve registrar, no mínimo: `order_id`, tipo de débito/crédito, valor bruto, taxa, valor líquido, moeda, idempotency key, evento externo, gateway transaction id, status, timestamps e origem da operação. Correções geram novas entradas; lançamentos antigos não são editados.

Valores devem usar `decimal` no C# e `numeric(19,4)` no PostgreSQL, com arredondamento explícito e testes de centavos. `decimal` reduz erros de ponto flutuante, mas não elimina regras de arredondamento.

### Processamento assíncrono

- Geração de PDF, moderação por IA, notificações e consultas externas são assíncronas.
- A IA auxilia a moderação, mas não substitui regra sanitária, análise humana ou exigência legal.
- A publicação deve continuar funcionando se um provedor de IA, CEP ou CNPJ estiver indisponível; o anúncio pode ficar em `PendingReview`.
- ViaCEP, BrasilAPI e IA são integrações opcionais, com timeout, retry limitado e fallback.

### Escopo do MVP

O MVP deve entregar nesta ordem: autenticação, persistência, anúncios, pedidos, webhook idempotente, ledger, check-in e liberação manual/agendada. Depois entram PDF, disputas, moderação assistida e integração institucional da Mumbuca. O fluxo Mumbuca presencial não oferece custódia online e deve deixar isso explícito ao comprador.

### Estado de implementação

Este documento é um blueprint. O repositório atual ainda contém apenas o healthcheck, o endpoint de elegibilidade, entidades iniciais e o contrato do adaptador de pagamentos. `DbContext`, migrations, autenticação Firebase, anúncios, pedidos, webhooks, ledger, disputas, PDF e integração Asaas ainda precisam ser implementados.

### Princípio Inegociável de Segurança
> **O app no celular NUNCA calcula comissão, altera status de pagamento, libera custódia ou transfere titularidade diretamente.**
> Toda operação financeira e contratual passa pela **API C# (.NET)** com validação do token do **Firebase Auth**, transações **ACID** no **PostgreSQL** e webhooks validados por assinatura.

---

## 4. Fluxo de Transferência Segura & Blindagem em 5 Camadas

```mermaid
sequenceDiagram
    actor C as Criador
    actor B as Comprador
    participant API as API .NET (Cloud Run + Postgres)
    participant GW as Asaas / Pagar.me (Split + Subconta)
    participant VET as Médico Veterinário (CRMV)

    C->>API: POST /api/v1/listings (Publicar animal/derivado/insumo)
    API->>API: SanitaryEligibilityService (bloqueia doença ativa, carência, silvestre, idade < 60d)
    API->>API: Moderação IA (Gemini) + grava no PostgreSQL + PostGIS
    API-->>C: Anúncio ativo (Selo Básico ou Selo Ouro CRMV)

    B->>API: POST /api/v1/orders (Pix / Cartão / Mumbuca Presencial)
    API->>GW: Cria cobrança na Subconta do Criador com Split + Retenção
    B->>GW: Efetua pagamento
    GW-->>API: Webhook PAYMENT_CONFIRMED → LedgerEntry(Hold)

    Note over C,B: Entrega / Retirada (ou Transporte c/ GTA)
    B->>API: POST /api/v1/orders/{id}/checkin (PIN + Foto/Vídeo de recebimento)
    API->>API: QuestPDF gera Contrato + Prontuário congelado (SHA-256)
    API->>GW: Libera Parcela 1 opcional (30% logística) | Retém 70% em custódia

    alt Sem disputa na Janela Sanitária (7d cães/gatos | 48-72h produção)
        API->>GW: Job libera 70% restantes → LedgerEntry(ReleaseFinal)
        API->>B: Transfere Passaporte Digital (Prontuário) no Firestore + PDF
    else Doença pré-existente / divergência dentro da janela
        B->>VET: Consulta presencial + Laudo com CRMV ativo
        B->>API: POST /api/v1/disputes (Laudo CRMV + NF clínica)
        API->>GW: Congela repasse restante até mediação
        Note over API: Resoluções: Cobertura parcial tratamento | Devolução + Estorno | Acordo
    end
```

---

## 5. Modelagem Relacional no PostgreSQL + PostGIS

```mermaid
erDiagram
    SELLER_PROFILES ||--o{ MARKETPLACE_LISTINGS : "publica"
    MARKETPLACE_LISTINGS ||--o{ MARKETPLACE_ORDERS : "gera"
    MARKETPLACE_ORDERS ||--o| ANIMAL_PASSPORTS : "congela e transfere"
    MARKETPLACE_ORDERS ||--o| ORDER_DISPUTES : "pode abrir"
    MARKETPLACE_ORDERS ||--o{ LEDGER_ENTRIES : "registra ACID"

    SELLER_PROFILES {
        uuid id PK
        string firebase_uid UK
        string farm_id
        string document_type "CPF ou CNPJ"
        string document_number
        string kyc_status "Pending | Verified | Suspended"
        string gateway_recipient_id
        boolean accepts_mumbuca
        string city
        string state
        int dispute_losses_count
        decimal rating_avg
    }

    MARKETPLACE_LISTINGS {
        uuid id PK
        uuid seller_profile_id FK
        string category "Animal | Derivado | Insumo"
        string species
        string breed
        string source_animal_id
        decimal price_brl
        boolean accepts_mumbuca
        string trust_tier "Basic | GoldCrmv"
        jsonb health_summary_json
        string city
        geography location_point "PostGIS SRID 4326"
        string status "Draft | Moderating | Active | Reserved | Sold | Blocked"
    }

    MARKETPLACE_ORDERS {
        uuid id PK
        uuid listing_id FK
        string buyer_firebase_uid
        uuid seller_profile_id FK
        string payment_method "Pix | Card | MumbucaInPerson"
        decimal gross_amount_brl
        decimal platform_fee_brl
        decimal seller_net_brl
        string escrow_status "AwaitingPayment | Held | PartialReleased | Released | Disputed | Refunded"
        string delivery_pin_hash
        timestamp delivered_at
        timestamp guarantee_ends_at
    }

    ANIMAL_PASSPORTS {
        uuid id PK
        uuid order_id FK
        string source_animal_id
        string from_firebase_uid
        string to_firebase_uid
        string pdf_storage_path
        string sha256_hash
        timestamp transferred_at
    }

    ORDER_DISPUTES {
        uuid id PK
        uuid order_id FK
        string opened_by_firebase_uid
        string reason_code "PreexistingDisease | BreedMismatch | NoDelivery"
        string vet_crmv_number
        string vet_report_storage_path
        string status "Open | UnderReview | ResolvedTreatment | ResolvedRefund | Rejected"
    }

    LEDGER_ENTRIES {
        uuid id PK
        uuid order_id FK
        string entry_type "Charge | Hold | Fee | ReleaseP1 | ReleaseFinal | Refund"
        decimal amount_brl
        string gateway_tx_id
        timestamp created_at
    }
```

---

## 6. Contratos REST da API C# (`FarmCare.Marketplace.Api`)

| Método & Rota | Auth | Responsabilidade |
| :--- | :--- | :--- |
| `GET /health` | Público | Healthcheck para Cloud Run |
| `POST /api/v1/eligibility/check` | Firebase JWT | Valida se o animal do prontuário pode ser anunciado (trava sanitária + cálculo de selo) |
| `GET /api/v1/listings` | Público | Busca paginada por cidade, raio (PostGIS km), categoria, espécie, raça e `acceptsMumbuca=true` |
| `POST /api/v1/listings` | Firebase JWT (Criador) | Cria anúncio validado + dispara moderação IA |
| `POST /api/v1/orders` | Firebase JWT (Comprador) | Cria pedido + cobrança com Split/Custódia no Asaas (ou fluxo presencial Mumbuca) |
| `POST /api/v1/orders/{id}/checkin` | Firebase JWT (Comprador) | Valida PIN de entrega + foto/vídeo + gera Passaporte Digital PDF (SHA-256) + inicia janela sanitária |
| `POST /api/v1/disputes` | Firebase JWT (Comprador) | Abre disputa dentro da janela exigindo número do **CRMV** e laudo médico veterinário |
| `POST /api/v1/webhooks/asaas` | Assinatura HMAC | Recebe confirmações de pagamento, split e estorno e grava no `LEDGER_ENTRIES` |
| `POST /api/v1/internal/escrow/release-due` | Cloud Scheduler IAM | Libera automaticamente pedidos cuja `guarantee_ends_at` expirou sem disputa aberta |

---

## 7. Gateways de Pagamento & Estratégia Mumbuca

- **Asaas (Fase 1):** subcontas por criador via API, Pix/Cartão com split nativo (evita bitributação) e excelente custo inicial (R\$ 0 fixo).
- **Pagar.me (Opcional Escala):** plugável na mesma interface `IPaymentGatewayAdapter` em C# sem alterar regras de domínio.
- **Moeda Mumbuca (Maricá/RJ):**
  - **Fase 1 (MVP):** criadores credenciados em Maricá marcam `acceptsMumbuca = true`; comprador pode fechar pedido com **Mumbuca presencial via Mumbuca Pay** + **Passaporte Digital PDF** (aviso explícito de ausência de custódia online na Fase 1).
  - **Fase 2 (Convênio):** com piloto rodando em Maricá, propor integração homologada ao **Banco Mumbuca** via novo adapter `MumbucaGatewayAdapter : IPaymentGatewayAdapter`.

---

## 8. Estimativa de Custos (MVP vs Escala)

| Serviço | MVP (0–100 pedidos/mês) | Crescimento (1.000 pedidos/mês) |
| :--- | :--- | :--- |
| **Google Cloud Run (.NET 10 Linux)** | **R\$ 0** (dependente do free tier vigente; scale-to-zero) | R\$ 40 – R\$ 150/mês |
| **PostgreSQL + PostGIS** (Neon/Supabase Free → Cloud SQL) | **R\$ 0 – R\$ 50/mês** | R\$ 150 – R\$ 350/mês |
| **Firebase (Auth, Firestore, Storage)** | R\$ 0 – R\$ 30/mês | R\$ 150 – R\$ 350/mês |
| **Gateway Split (Asaas)** | R\$ 0 fixo (~R\$ 1,99 Pix / ~2,99% cartão) | Negociável por volume |
| **Gemini API (Moderação IA)** | R\$ 0 (Free Tier) – R\$ 30/mês | R\$ 150 – R\$ 350/mês |
| **Revisão Jurídica (Termos + Contrato PDF)** | R\$ 1.500 – R\$ 3.500 *(único antes de dinheiro real)* | Pontual |

---

## 9. Roadmap de Implementação (4 Sprints)

1. **Sprint 1 — Core C# + Vitrine `/mercado`:** finalizar EF Core + PostgreSQL/PostGIS em `marketplace-api/`, publicar no Cloud Run e criar a tela `/mercado` no app Expo com filtro por cidade, categoria, selo sanitário e **"Aceita Mumbuca"**.
2. **Sprint 2 — Passaporte Digital (QuestPDF + SHA-256) & Check-in:** geração do contrato + prontuário congelado no servidor, confirmação de entrega por PIN/QR, transferência de titularidade no Firestore e piloto **Mumbuca presencial** em Maricá.
3. **Sprint 3 — Asaas Split, Custódia & Disputas CRMV:** `AsaasPaymentGatewayAdapter`, webhooks HMAC, `LedgerEntries` ACID, job automático de liberação após 48h/7d e fluxo de disputa com laudo CRMV.
4. **Sprint 4 — Moderação IA Antifraude & Parceria Institucional:** filtro automático anti-silvestre/IBAMA com Gemini + onboarding de 20–30 produtores locais + apresentação ao Banco Mumbuca.

---

## 10. Organização em 2 Repositórios no GitHub

- **App Mobile/Web (Expo + Firebase):** `https://github.com/rafapcdev/app-fazenda`
- **Backend Marketplace (C# .NET 10 LTS + PostgreSQL/PostGIS):** `https://github.com/rafapcdev/farmcare-marketplace-api`

```text
farmcare-marketplace-api/                    # Repositório dedicado (C# .NET 10 LTS)
├── Dockerfile                               # Multi-stage Linux leve p/ Google Cloud Run
├── docker-compose.yml                       # PostgreSQL 16 + PostGIS local em 1 comando
├── FarmCare.Marketplace.Api.csproj          # EF Core, Npgsql/PostGIS, FirebaseAdmin, QuestPDF
├── Program.cs                               # Minimal API + Swagger + /health + /eligibility/check
├── Domain/
│   ├── MarketplaceEntities.cs               # Entidades com decimal (128-bit) e Ledger ACID
│   └── SanitaryEligibilityService.cs        # Trava sanitária, idade mín., anti-silvestre e Selos
├── Payments/
│   └── IPaymentGatewayAdapter.cs            # Contrato de Split, Custódia 2 estágios e Mumbuca
└── .github/workflows/ci-dotnet.yml          # Build & validação automática .NET 10 no GitHub Actions
```
