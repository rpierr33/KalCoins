# KalCoins — Closed-Loop Token Platform

A centralized, closed-loop token credit platform. Users register, purchase platform tokens (pegged to USD), trade tokens with other users in real time, and sell tokens back to the platform. The platform operates a fee-generating intermediary model with a centralized ledger.

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS + shadcn/ui |
| Database | PostgreSQL via Prisma |
| Auth | NextAuth.js v5 (credentials + JWT) |
| Realtime | Socket.IO (separate server) |
| Cache | Redis + ioredis |
| Payments | Stripe (abstracted) |
| Validation | Zod (shared schemas) |
| Money Math | decimal.js |
| State | TanStack Query v5 |

## Local Development Setup

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- npm 10+

### 1. Clone & Install

```bash
git clone <repo-url>
cd KalCoins
npm install
```

### 2. Environment Setup

```bash
cp .env.example .env.local
# Edit .env.local with your values (Stripe keys, etc.)
```

### 3. Start Infrastructure

```bash
docker-compose up -d postgres redis
```

### 4. Database Setup

```bash
npx prisma generate
npx prisma db push
npx prisma db seed
```

### 5. Start Development Servers

```bash
# Terminal 1 — Next.js app
cd apps/web && npm run dev

# Terminal 2 — Socket.IO server
cd apps/socket && npm run dev
```

The app runs at http://localhost:3000, socket server at http://localhost:3001.

### 6. Demo Accounts

| User | Email | Password | Role |
|---|---|---|---|
| Admin | admin@platform.local | AdminSeed123! | SUPER_ADMIN |
| Alice | alice@demo.local | DemoPass123! | USER |
| Bob | bob@demo.local | DemoPass123! | USER |
| Chloe | chloe@demo.local | DemoPass123! | USER |

## Architecture

### Ledger-First Design
Every token movement creates immutable `LedgerEntry` rows inside a DB transaction. No balance is ever mutated by `balance += x`. The `cachedBalance` field on wallets is a snapshot updated after each confirmed ledger operation.

### Double-Entry Accounting
All token operations (purchase, trade, cashout, mint) create balanced ledger transactions where debits equal credits (except minting, which is single-sided token creation).

### Fee Model
- **Purchase:** 2% deducted from gross tokens before crediting user
- **Trade:** 3% deducted from gross before crediting recipient (sender pays full amount)
- **Cashout:** 4% deducted from gross before redemption

### Socket.IO Architecture
A separate Express + Socket.IO server runs alongside Next.js. Both share PostgreSQL and Redis. The socket server handles real-time presence, chat, and trade notifications.

## Core Flows

1. **Register** → verify email → access dashboard
2. **Buy tokens** → pay in local currency via Stripe → receive tokens minus fee
3. **Trade tokens** → send to user → ledger debit/credit/fee
4. **Chat** → see online users → initiate trade from conversation
5. **Cash out** → submit request → admin review → payout minus fee
6. **Admin** → mint tokens → manage users → review cashouts → audit ledger

## Docker (Full Stack)

```bash
docker-compose up --build
```

This starts PostgreSQL, Redis, the Next.js web app, and the Socket.IO server.

## Production Hardening Roadmap

1. **KYC/AML** — Integrate Persona or Sumsub at `ComplianceService` boundaries
2. **Sanctions screening** — OFAC/UN list check via Dow Jones or Refinitiv
3. **Payout rails** — Integrate Wise or Stripe Connect for fiat disbursement
4. **Fraud scoring** — Velocity rules engine in `ComplianceService`
5. **2FA** — TOTP at login for all users, enforced for admins
6. **Email delivery** — Swap console logger for SendGrid/Postmark
7. **Secrets management** — Migrate to Vault or AWS Secrets Manager
8. **Observability** — Datadog or Grafana + Prometheus (Pino structured logs ready)
9. **DB read replicas** — Admin ledger queries on replica
10. **Legal** — MSB registration, Terms of Service, Privacy Policy

## Project Structure

```
├── apps/
│   ├── web/          # Next.js 14 App Router
│   │   ├── app/      # Pages and API routes
│   │   ├── components/ # UI components
│   │   ├── lib/      # Foundation (db, redis, auth, stripe, fx, etc.)
│   │   ├── services/ # Business logic (ledger, trade, cashout, etc.)
│   │   ├── hooks/    # React hooks (wallet, socket, presence, chat)
│   │   └── ...
│   └── socket/       # Standalone Socket.IO server
│       └── src/      # Handlers, middleware, lib
├── packages/
│   └── shared/       # Shared types + Zod schemas
├── prisma/           # Schema + migrations + seed
├── docker-compose.yml
└── ...
```
