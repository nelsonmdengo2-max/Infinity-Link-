# INFINITY LINK

**Multi-vendor marketplace + professional services platform for Tanzania — built to scale worldwide.**

Jukwaa la biashara mtandaoni: maduka mengi (multi-vendor) pamoja na huduma za wataalamu, malipo ya TZS, Kiswahili na Kiingereza. Registration ni **BURE** kwa kila role; jukwaa linapata mapato kupitia **commission pekee** (hakuna subscription).

---

## What is inside (MVP v1)

| Area | Capabilities |
| --- | --- |
| Marketplace | Vendor shops, product categories, variants, inventory, multi-vendor cart (parent order + vendor sub-orders), coupons-ready schema |
| Professional services | Professional profiles, categories, services; **two booking modes**: direct booking (Mode A) and quotation requests with offers (Mode B) |
| Commerce | Cart, checkout with delivery fee per region, order lifecycle with status history, wishlist |
| Payments | Pluggable adapter architecture. v1 ships a **simulated (MOCK) gateway** — success/failure simulation pages, idempotent PaymentIntents, webhook endpoint. Real M-Pesa / TigoPesa / card adapters plug into the same interface in v2 |
| Money engine | Immutable **double-entry ledger**, commission snapshots at purchase time (10% products / 15% services — configurable server-side per category), vendor/professional payable balances, withdrawals, refunds & disputes |
| Dashboards | Customer, Vendor, Professional and Admin (Super / Finance / Support / Moderator separation) |
| Communication | Conversation messaging, notifications with unread count API |
| Trust | Ratings & reviews (verified purchases), reports & moderation |
| Platform | Bilingual UI (English + Kiswahili toggle), TZS formatting, delivery zones, audit log, platform settings, global tables (countries, regions, cities) |

**Non-negotiables enforced in code:** money is `Decimal` (never float); frontend payment success is never trusted — settlement happens through the webhook/confirm endpoint with commission snapshot + ledger entries; registration is free; revenue is commission-only.

## Tech stack

- **Next.js 16** (App Router, TypeScript strict) + **React 19**
- **PostgreSQL + Prisma 6** (63 models — identity, commerce, professionals, finance, trust, global)
- **Tailwind CSS v4** (brand: navy `#0B1F3A`, blue `#1D4ED8`, turquoise `#14B8A6`)
- Auth: JWT session cookie (`jose`, HS256) + bcryptjs password hashing, middleware route protection + server-side role guards
- Local database: **embedded PostgreSQL** via npm (no Docker needed)

## Project structure

```
src/
  app/                 # routes: public storefront, checkout, /dashboard, /vendor, /pro, /admin
    api/               # REST endpoints (auth, checkout, payments, bookings, admin, ...)
  components/          # UI kit, cards, dashboards, messaging
  lib/
    actions/           # server actions (cart, checkout, orders, bookings, ...)
    payments/          # settlement engine (commission snapshot + ledger)
    auth.ts            # session/role helpers     auth_guard.ts  # page guards
    ledger.ts          # double-entry ledger      constants.ts   # statuses, commission rates, delivery fees
    money.ts  notify.ts  i18n.ts  svg.ts
  dictionaries/        # en.ts + sw.ts
prisma/schema.prisma   # full data model
scripts/
  start-db.mjs         # embedded PostgreSQL launcher (port 5432, ./data/pgdata)
  seed.mjs             # Tanzania launch data + demo accounts (idempotent)
```

## Getting started (local)

Prerequisites: **Node.js 20.9+** and npm.

```bash
# 1. install dependencies (runs prisma generate automatically)
npm install

# 2. create your .env (see table below) — local dev values:
#    DATABASE_URL="postgresql://infinity:infinity_local@127.0.0.1:5432/infinity_link"
#    AUTH_SECRET="<any long random string>"

# 3. start the embedded PostgreSQL server (keeps running)
npm run db:up

# 4. push the schema and seed Tanzania launch data
npm run db:push
npm run db:seed

# 5. run the app
npm run dev          # http://localhost:3000
```

## Demo accounts (after seeding)

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `admin@infinitylink.co.tz` | `Admin#2026` |
| Finance Admin | `finance@infinitylink.co.tz` | `Finance#2026` |
| Support Admin | `support@infinitylink.co.tz` | `Support#2026` |
| Moderator | `moderator@infinitylink.co.tz` | `Moderator#2026` |
| Vendor | `dala@kigamboniglass.co.tz` | `Vendor#2026` |
| Professional | `amani@prolink.co.tz` | `Pro#2026` |
| Customer | `juma@example.com` | `Customer#2026` |

Change these before any real launch.

## Environment variables

| Variable | Purpose | Notes |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | **Runtime (app):** use the *pooled* string on Neon. **Schema push (`prisma db push`):** use the *direct* (non-pooled) string. |
| `AUTH_SECRET` | Signs the JWT session cookie | 32+ random chars. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_APP_URL` | Public base URL | e.g. `https://your-app.vercel.app` |

## Deploying to production (Neon + Vercel)

### 1. Database — Neon PostgreSQL

1. Create a free project at [neon.tech](https://neon.tech) (region close to Tanzania, e.g. EU or US).
2. Copy **both** connection strings Neon offers:
   - **Pooled** (`...-pooler...`) → for the app runtime.
   - **Direct** (no `-pooler`) → for running `npx prisma db push` (DDL needs a direct connection).
3. Push the schema to Neon from your machine:

```bash
# with DATABASE_URL temporarily set to the DIRECT Neon string
npx prisma db push
# optional: load demo data (set DATABASE_URL to the pooled string first)
npm run db:seed
```

### 2. Hosting — Vercel

1. Push this repository to GitHub (already done if you are reading this on GitHub).
2. Go to [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo.
3. Vercel detects **Next.js** automatically — no build settings changes needed.
4. Add the three environment variables from the table above (`DATABASE_URL` = **pooled** Neon string, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL` = your final Vercel domain).
5. **Deploy.** First build pushes nothing to the DB; the schema came from step 1.

### 3. After deploy

- Visit your Vercel URL, log in with an admin demo account (or your own), create categories/shops or re-seed on Neon.
- When you are ready for real payments in v2, implement the adapter interface in `src/lib/payments` (M-Pesa, TigoPesa, cards) — settlement, commission and ledger logic stays untouched.

## Money & commission model

- Product orders: platform commission **10%** of the items subtotal (delivery is never commissioned).
- Service bookings/quotations: platform commission **15%**.
- Rates live in `src/lib/constants.ts` and the `CommissionRule` table — changeable server-side per category without redeploying the client.
- Every settled payment writes a `CommissionSnapshot` plus balanced `LedgerTransaction`/`LedgerEntry` rows (debit clearing account, credit vendor/professional payable net + credit platform commission). Balances are derived from the ledger, never incremented ad hoc.
