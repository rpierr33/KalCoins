# KalCoins — Closed-Loop Token Platform

A centralized, closed-loop token credit platform with three user roles. Users purchase platform tokens (pegged to USD), trade tokens with others in real time, and sell tokens back to the platform. Agents operate as licensed intermediaries, transacting on behalf of non-users (beneficiaries) at reduced fees. The platform operates a fee-generating intermediary model with a centralized double-entry ledger.

## User Roles

| Role | Purpose | Fee Tier | Key Features |
|---|---|---|---|
| **User** | Regular person sending tokens to loved ones | Standard (2% / 3% / 4%) | Buy, trade, cash out, chat |
| **Agent** | Bulk buyer / licensed intermediary | Reduced (1% / 1.5% / 2%) | Beneficiary management, send on behalf, higher limits |
| **Admin** | Platform operator | N/A | Mint tokens, verify agents, approve cashouts, audit ledger |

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

## Quick Start (Mock Mode — No Database Required)

The fastest way to see the app running:

```bash
git clone https://github.com/rpierr33/KalCoins.git
cd KalCoins
npm install
cp .env.example apps/web/.env.local
```

Add `MOCK_MODE=true` to `apps/web/.env.local`, then:

```bash
cd apps/web && npx next dev
```

Open http://localhost:3000 and sign in with any of the demo accounts below. **Any password works in mock mode.**

## Demo Accounts

| User | Email | Password | Role | What You'll See |
|---|---|---|---|---|
| Admin | admin@platform.local | any | SUPER_ADMIN | Admin panel at `/admin` |
| Alice | alice@demo.local | any | USER | User dashboard, wallet, trade, chat |
| Bob | bob_agent@demo.local | any | AGENT | Agent dashboard, beneficiaries, send on behalf |
| Chloe | chloe@demo.local | any | USER | User dashboard |

## Full Setup (With Database)

### Prerequisites
- Node.js 20+
- Docker & Docker Compose (or local PostgreSQL + Redis)
- npm 10+

### 1. Clone & Install

```bash
git clone https://github.com/rpierr33/KalCoins.git
cd KalCoins
npm install
```

### 2. Environment Setup

```bash
cp .env.example apps/web/.env.local
# Edit apps/web/.env.local with your real credentials
# See CREDENTIALS_GUIDE.html for full details
```

### 3. Start Infrastructure

```bash
docker compose up -d postgres redis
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

## Architecture

### Ledger-First Design
Every token movement creates immutable `LedgerEntry` rows inside a DB transaction. No balance is ever mutated by `balance += x`. The cached balance on wallets is a snapshot updated after each confirmed ledger operation.

### Double-Entry Accounting
All token operations (purchase, trade, cashout, mint) create balanced ledger transactions where debits equal credits (except minting, which is single-sided token creation).

### Fee Model

| Operation | User Rate | Agent Rate |
|---|---|---|
| Purchase | 2% | 1% |
| Trade | 3% | 1.5% |
| Cashout | 4% | 2% |

Fees are deducted from gross before crediting the recipient. Sender always pays the full gross amount.

### Agent System
Agents are verified intermediaries who:
- Buy tokens in bulk at reduced fee rates
- Manage a list of **beneficiaries** (non-platform users)
- Execute trades on behalf of beneficiaries
- Have configurable daily/monthly transaction limits
- Must be verified by an admin before transacting

### Socket.IO Architecture
A separate Express + Socket.IO server runs alongside Next.js. Both share PostgreSQL and Redis. The socket server handles real-time presence, chat, and trade notifications.

## Core Flows

1. **Register** → verify email → access dashboard
2. **Buy tokens** → pay in local currency via Stripe → receive tokens minus fee
3. **Trade tokens** → send to user → ledger debit/credit/fee
4. **Chat** → see online users → initiate trade from conversation
5. **Cash out** → submit request → admin review → payout minus fee
6. **Agent: Send on behalf** → select beneficiary → enter recipient + amount → execute at reduced fee
7. **Admin** → mint tokens → verify agents → manage users → review cashouts → audit ledger

## Docker (Full Stack)

```bash
docker compose up --build
```

This starts PostgreSQL, Redis, the Next.js web app, and the Socket.IO server.

## Required Credentials for Production

See `CREDENTIALS_GUIDE.html` for the complete list. Key ones:

| Variable | Source |
|---|---|
| `DATABASE_URL` | PostgreSQL (Supabase, Neon, Railway, or Docker) |
| `REDIS_URL` | Redis (Upstash, Railway, or Docker) |
| `NEXTAUTH_SECRET` | `openssl rand -base64 64` |
| `STRIPE_SECRET_KEY` | Stripe Dashboard |
| `STRIPE_WEBHOOK_SECRET` | Stripe Dashboard → Webhooks |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe Dashboard |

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
│   ├── web/                 # Next.js 14 App Router
│   │   ├── app/             # Pages and API routes
│   │   │   ├── (public)/    # Landing, sign-in, sign-up
│   │   │   ├── (auth)/      # Protected user + agent pages
│   │   │   ├── admin/       # Admin panel pages
│   │   │   └── api/         # 38 API routes
│   │   ├── components/      # 50 UI components
│   │   │   ├── ui/          # shadcn/ui primitives
│   │   │   ├── layout/      # AppShell, Sidebar, AdminShell
│   │   │   ├── dashboard/   # Balance, QuickActions, Activity
│   │   │   ├── wallet/      # Buy, Trade, Cashout forms
│   │   │   ├── chat/        # Conversations, Messages, InlineTrade
│   │   │   ├── agent/       # Agent dashboard, beneficiaries, send on behalf
│   │   │   └── admin/       # User table, ledger, cashout queue
│   │   ├── lib/             # Foundation (db, auth, stripe, fx, mock-data)
│   │   ├── services/        # Business logic (ledger, trade, agent, etc.)
│   │   └── hooks/           # React hooks (wallet, socket, chat)
│   └── socket/              # Standalone Socket.IO server
├── packages/
│   └── shared/              # Shared TypeScript types + Zod schemas
├── prisma/                  # Schema + seed
├── docker-compose.yml
└── CREDENTIALS_GUIDE.html   # Full credentials reference (save as PDF)
```
