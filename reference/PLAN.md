# Inspire Broadband Sales CRM — Rebuild & On-Prem Deployment

## Context

`/Users/rahil/Programming/Inspire-Sales-CRM` currently contains a working **prototype**, not a real application:

- `inspire-broadband-crm.html` — a single-file, client-only mockup (vanilla JS, ~3000 lines). All state lives in the browser's `localStorage`; there is no server, no shared database, and passwords are stored as plain text. It is fully featured as a *spec of intended behavior*, but cannot support multiple real users, doesn't survive across devices, and has no real security.
- `INS CRM Rule.xlsx` — a 10-sheet Bengali business-rules document that precisely defines validation rules, the lead pipeline, role permissions, report formulas, and backup rules.
- `inspire-broadband-crm-sample-data (1).xlsx` — sample Leads/Customers/Sales Team rows in the exact column layout the app imports/exports.
- A PPTX user guide, confirming this was built and shared as a demo, not a deployed system.

The goal: turn this into a real multi-user web application — proper database, authentication, role-based access control enforced server-side, and a Docker-based deployment the user can run **on their own server** (not a cloud SaaS). The prototype's business logic and visual identity are the source of truth for *what* to build; this plan is about *how* to build it properly.

**Confirmed with the user:**
- Stack: **Next.js (App Router, TypeScript)** as a single full-stack app.
- Database: **PostgreSQL** via **Prisma**.
- Deployment: **Docker Compose** on-prem (app + Postgres + reverse proxy), with docs suitable for a small business's IT admin, not a DevOps team.
- Design: keep the current visual identity (teal/paper palette, bilingual Bengali+English labels, sidebar layout) — this is a readability/polish pass, not a redesign.

## Extracted data model & business rules

**Entities** (currently ad-hoc JS objects in the prototype, to become Postgres tables via Prisma):
- `SalesPerson`: name, phone, per-month targets (`{"YYYY-MM": amountTk}`)
- `Lead`: name, phone, area (free text), package ("20/30/50/100/200 Mbps"), source (Facebook/Referral/Walk-in/Phone Call/Website/Visit/Sales Booth/Other), boothLocation (shown only when source = Sales Booth), connectionType (Corporate/Home, default Home), salesPerson, status (New→Contacted→Interested→Negotiation→Won/Lost, default New), followUp date, probable-sale value (Tk), entryDate, notes, follow-up history (audit trail of reschedules)
- `Customer`: name, phone, area, package, connectionType, monthly bill, salesPerson, joinDate, connStatus (Active/Inactive/Suspended, default Active), notes
- `AdminUser`: name, username, password (must be hashed — currently plaintext in the prototype), role, optional link to a `SalesPerson` (scopes that user to only their own data everywhere — dashboard, leads, customers, team, reports, exports)
- `Role`: per-feature permissions (10 features × view/read/write/delete). Three defaults ship out of the box — Admin (all on), Manager (all on except Admin Users & Role Management), Sales Agent (view/read/write, no delete, only on Dashboard/Leads/Follow-ups/Customers/Search). Custom roles can be created (default all-off); at least one role must always exist.
- `Area` / `BoothLocation`: simple reference lists (autocomplete aids, not hard foreign keys)

**Key business rules to preserve exactly:**
- Phone: 11 digits, must start with `0`; live duplicate-check as the user types, hard block on save, showing the existing lead's name/agent/date.
- The instant a Lead's status becomes **Won**, a Customer is auto-created from it (carrying name/phone/area/package/connectionType/salesPerson, joinDate=today, connStatus=Active) — unless a customer with that name+phone already exists.
- Achievement % = `min(100, sum(value of Won leads in period) / sum(targets across spanned months) * 100)`.
- Data scoping: a user linked to a SalesPerson must never see other agents' leads/customers/reports — enforced server-side on every query, not just hidden in the UI.
- Follow-ups view: every lead with a follow-up date that isn't Won/Lost, sorted by days-until-due (overdue first), with a "today" banner distinguishing done vs. pending calls.
- Reports: total/won/lost/in-progress/total-won-sale/win-rate, status breakdown, lead volume by SalesPerson × day/month/year, SalesPerson × Area, SalesPerson × Corporate/Home (leads and customers), per-source breakdown, "all-time" quick range.
- Excel **export** must preserve the exact column headers seen in the sample-data file (e.g. Leads: `Added Date, Customer Name, Phone, Area, Package, Lead Source, Connection Type, Sales Person, Status, Follow-up Date, Probable Sale (Tk), Notes`) — used for sharing/offline analysis, not as a data-entry path.
- Full JSON backup/restore of everything, in addition to real Postgres-level backups.
- **Note:** unlike the prototype, the rebuilt app will **not** ship a general "Import from Excel" feature — the CRM is the system of record and data is entered directly through it, not bulk-loaded from spreadsheets on an ongoing basis. The sample Excel file is only used once, during initial setup, to seed the new database (Phase 1) — that's a one-off migration script, not an in-app feature exposed to users.
- Seeded default login: `admin` / `admin123`, with a forced password-change gate (the prototype has no such gate — necessary once this is a real credential).

## Implementation plan

### Phase 0 — Scaffolding
Next.js + TypeScript project, Tailwind configured with tokens lifted directly from the prototype's `:root` CSS (`--ink:#12213B`, `--signal:#0E8E92`, `--paper:#FAF8F2`, `--amber`, `--coral`, `--green`, etc.), Prisma initialized, Docker Compose skeleton (app + Postgres only). Checkpoint: `docker compose up` gives a working empty app connected to Postgres.

### Phase 1 — Schema, migrations, seed
Prisma schema modeling all entities above, including a **relational** permission model (`Role` → `Permission` rows per feature, not a JSON blob — indexable, and new features can be added via migration). `Lead.phone` gets a DB-level unique constraint as a second line of defense behind the app-level duplicate check. A one-off setup script (`scripts/seed-from-excel.ts`, run manually once during initial deployment, not an in-app feature) creates the 3 default roles, the admin user (`mustChangePassword: true`), Areas/Booths, and loads `inspire-broadband-crm-sample-data (1).xlsx` as starting data — this is purely to bootstrap the new database with the user's existing data, not an ongoing Excel-import capability. Checkpoint: `prisma studio` shows correctly seeded data matching the sample file.

### Phase 2 — Auth & scoping
NextAuth (Auth.js) Credentials provider, JWT session (no DB session table needed), `bcryptjs` for password hashing. Session carries only `{userId, roleId, linkedSalesPersonId}` — permissions are re-read from the DB per request (not cached in the token), so a Role Management edit takes effect immediately instead of only at next login. A shared `getScopedWhere(ctx)` helper (the direct analog of the prototype's `scopedLeads()/scopedCustomers()/scopedSalesPeople()`) is spread into every Lead/Customer/SalesPerson/report query. `mustChangePassword` gate blocks the dashboard until cleared. Checkpoint: can log in as seeded admin, forced through password change, scoping helper covered by tests.

### Phase 3 — Core CRUD & business logic
Leads, Customers (incl. transactional auto-conversion-on-Won + duplicate protection), Sales Team/targets, Areas/Booths, Follow-ups, Search — as Next.js server actions + pages. Live duplicate-phone check via a small route handler backing a debounced client hook. Every validation rule from the `Lead নিয়ম`/`Customer নিয়ম` sheets is enforced with Zod schemas. No RBAC gating yet at this phase — just correctness of the domain logic. Checkpoint: every validation rule manually verified against the rules spreadsheet.

### Phase 4 — RBAC
`requirePermission(feature, action)` wired into every server action and page (not just hiding UI elements). Role Management UI reproducing the prototype's feature × permission grid, with the "at least one role must exist" and "must click Save" rules preserved. Checkpoint: a test user with the Sales Agent role, linked to one salesperson, genuinely cannot reach other agents' data through any route — including report and export endpoints.

### Phase 5 — Reporting
All report calculations become Postgres aggregation queries (`groupBy`, `_sum`, `_count`, and `date_trunc` raw queries for the day/month/year lead-volume pivot) instead of the prototype's client-side array loops. Checkpoint: totals cross-check against the sums of their breakdowns, matching the prototype's own internal consistency.

### Phase 6 — Excel export & JSON backup/restore
Server-side Excel generation via `exceljs`, reproducing the exact sheet/column layouts from the prototype's export function and the sample-data file — export only, no general-purpose Excel import feature (see note above; the CRM is the system of record). JSON backup/restore of all tables for admins, as a convenience layer on top of real Postgres backups. Checkpoint: export produces a spreadsheet matching the expected column layout; JSON backup/restore round-trips correctly in a scratch DB.

### Phase 7 — UI/design polish
Componentize the prototype's repeated inline-styled patterns (`Button`, `KpiCard`, `StatusBadge`, `Table`, `Modal`) using the lifted color tokens, self-hosted fonts (Space Grotesk / Inter / Noto Sans Bengali — vendored, not Google Fonts CDN, since this runs on-prem), a consolidated type scale, and a contrast check on the muted-text color. Layout (dark sidebar, paper content area) stays as-is. Checkpoint: visual continuity confirmed against the prototype; accessibility pass (contrast, focus states, keyboard nav on modals).

### Phase 8 — Deployment hardening
Multi-stage Dockerfile (Next.js standalone output), `docker-compose.yml` with `app` + `db` (Postgres) + `proxy` (Caddy, for low-maintenance automatic HTTPS), migrations run automatically on container start (`prisma migrate deploy`), scheduled `pg_dump` backups (cron or a backup sidecar container), and a `docs/DEPLOY.md` written at "small IT admin" level: install → configure `.env` → `docker compose up -d` → first-login password change → backup setup → update procedure. Checkpoint: following `DEPLOY.md` from scratch on a clean machine succeeds.

## Reference files
- Prototype (source of truth for behavior): `reference/inspire-broadband-crm.html`
- Business rules spec: `reference/INS CRM Rule.xlsx`
- Sample data / Excel schema reference: `reference/inspire-broadband-crm-sample-data (1).xlsx`

All three live in this repo under `reference/` (copied in from the original demo folder) so every task can reach them via a relative path without leaving the repo.

## Verification approach
- Each phase's checkpoint (above) should be manually confirmed before moving to the next.
- Phase 3's validation rules and Phase 5's report formulas should be checked line-by-line against the `INS CRM Rule.xlsx` sheets, since that document is the authoritative spec.
- Phase 4's scoping must be verified by actually logging in as a scoped Sales Agent test user and confirming no cross-agent data leaks through any page, server action, report, or export.
- Phase 8's deployment should be dry-run on a clean VM or container before calling it done, following `docs/DEPLOY.md` exactly as an IT admin would.

## Global Constraints

These apply to every task below:

- **Language/stack**: TypeScript throughout. Next.js 15 App Router. Prisma ORM against PostgreSQL. Zod for all input validation. Tailwind CSS for styling.
- **No client-trusted authorization.** Every permission check and every data-scoping filter (`getScopedWhere`) must be enforced in server-side code (server actions / route handlers), never only in the UI. A request crafted to bypass the UI must still be blocked.
- **Money fields** are `Int` (Taka, whole units — the source data has no paisa/fractional amounts).
- **Dates** stored as `@db.Date` (no time component) for business dates (entryDate, followUpDate, joinDate, target month), matching the prototype's `YYYY-MM-DD` semantics.
- **No ongoing Excel import feature.** Excel is export-only in the running app. The one exception is the one-off `scripts/seed-from-excel.ts` used during initial setup (Task 3) — not exposed in the UI.
- **No placeholder/TODO code.** Every task must leave the app building and running (`npm run build` succeeds; for tasks touching the DB, `prisma migrate dev` / `prisma migrate deploy` succeeds against a real Postgres instance — use the `db` service from `docker-compose.yml`, started via `docker compose up -d db`, for local verification).
- **Tests**: use Vitest for unit tests (validation logic, scoping helper, report aggregation math, achievement-% calc). Business-logic-heavy tasks (validation, scoping, auto-conversion, report math) need unit tests; simple CRUD boilerplate and UI-only tasks do not require exhaustive tests but should be manually verified and the verification steps described in the implementer's report.
- **Commit as you go**: each task should be one or more focused commits, not one giant commit, with clear messages.
- **Bilingual labels**: preserve the prototype's mix of Bengali UI copy (labels, buttons, messages) and English data/field names — do not translate everything to English, and do not translate everything to Bengali. Match the prototype's existing choice per string where a direct analog exists in `reference/inspire-broadband-crm.html`.

## Tasks

### Task 1: Project scaffolding

Set up the base Next.js project and local dev infrastructure.

- Initialize a Next.js 15 project with the App Router and TypeScript at the repo root (`npx create-next-app@latest . --typescript --tailwind --app --eslint --src-dir --import-alias "@/*"` or equivalent manual setup — use whatever the current stable `create-next-app` produces, then verify `npm run build` and `npm run dev` both work).
- Configure Tailwind with a custom theme extension carrying these exact design tokens, lifted from `reference/inspire-broadband-crm.html` lines 12-29 (`:root` CSS variables):
  - `ink: #12213B`, `ink-soft: #33456A`, `paper: #FAF8F2`, `card: #FFFFFF`, `line: #E4DFD2`
  - `signal: #0E8E92`, `signal-dark: #0A6669`, `signal-tint: #E1F3F1`
  - `amber: #DE9A34`, `amber-tint: #FBEEDC`
  - `coral: #D95B44`, `coral-tint: #FBE7E2`
  - `green: #2E8B57`, `green-tint: #E4F3E9`
  - `muted: #6D7690`
  - `radius: 12px` (as a Tailwind `borderRadius` extension, e.g. `DEFAULT: '12px'`)
  Expose these as Tailwind color names (e.g. `bg-ink`, `text-signal`, `bg-paper`) usable throughout the app — do not hardcode hex values in components.
- Add `prettier` + `eslint` config consistent with Next.js defaults; add an `npm run lint` and `npm run typecheck` (`tsc --noEmit`) script.
- Add `.gitignore` covering `node_modules`, `.next`, `.env`, `.env.local`, and any Prisma-generated client output directory if configured outside `node_modules`.
- Create a `docker-compose.yml` at repo root with two services for now (more added in Task 14):
  - `db`: `postgres:16-alpine`, environment `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` read from `.env`, a named volume `pgdata:/var/lib/postgresql/data`, port `5432` exposed to host for local dev, and a healthcheck (`pg_isready`).
  - `app`: build context `.` (Dockerfile can be a minimal placeholder for now — full multi-stage build is Task 14 — just enough that `docker compose config` validates), `depends_on: db` with the healthcheck condition, env `DATABASE_URL` pointing at the `db` service.
- Add `.env.example` with `DATABASE_URL=postgresql://crm:crm@localhost:5432/crm`, `POSTGRES_USER=crm`, `POSTGRES_PASSWORD=crm`, `POSTGRES_DB=crm` (dev-only placeholder credentials, clearly commented as such).
- Verify: `npm run build` succeeds on a fresh `npx create-next-app` default page; `docker compose up -d db` starts Postgres and `docker compose ps` shows it healthy.

No dependency on other tasks — this is the foundation everything else builds on.

### Task 2: Prisma schema, migrations, and core seed

Model the full data domain and get a migrated, seeded database (roles/admin user/reference lists only — sample business data is Task 3).

- Add Prisma (`npm install prisma --save-dev`, `npm install @prisma/client`), `npx prisma init` targeting the `DATABASE_URL` from `.env`.
- Write `prisma/schema.prisma` with exactly these models (this is the authoritative schema — do not deviate from field names/types without a documented reason in your report):

```prisma
enum Feature {
  DASHBOARD
  LEADS
  FOLLOWUP
  CUSTOMERS
  TEAM
  REPORT
  SEARCH
  EXPORT_IMPORT
  ADMIN_USERS
  ROLE_MANAGEMENT
}

enum LeadStatus { NEW CONTACTED INTERESTED NEGOTIATION WON LOST }
enum LeadSource { FACEBOOK REFERRAL WALK_IN PHONE_CALL WEBSITE VISIT SALES_BOOTH OTHER }
enum ConnectionType { CORPORATE HOME }
enum ConnectionStatus { ACTIVE INACTIVE SUSPENDED }

model Role {
  id          String       @id @default(cuid())
  name        String       @unique
  permissions Permission[]
  users       User[]
  createdAt   DateTime     @default(now())
}

model Permission {
  id      String  @id @default(cuid())
  roleId  String
  role    Role    @relation(fields: [roleId], references: [id], onDelete: Cascade)
  feature Feature
  view    Boolean @default(false)
  read    Boolean @default(false)
  write   Boolean @default(false)
  delete  Boolean @default(false)
  @@unique([roleId, feature])
}

model User {
  id                  String       @id @default(cuid())
  name                String
  username            String       @unique
  passwordHash        String
  roleId              String
  role                Role         @relation(fields: [roleId], references: [id])
  linkedSalesPersonId String?
  linkedSalesPerson   SalesPerson? @relation(fields: [linkedSalesPersonId], references: [id])
  mustChangePassword  Boolean      @default(false)
  createdAt           DateTime     @default(now())
}

model SalesPerson {
  id        String        @id @default(cuid())
  name      String
  phone     String?
  targets   SalesTarget[]
  leads     Lead[]
  customers Customer[]
  users     User[]
  createdAt DateTime      @default(now())
}

model SalesTarget {
  id            String      @id @default(cuid())
  salesPersonId String
  salesPerson   SalesPerson @relation(fields: [salesPersonId], references: [id], onDelete: Cascade)
  month         String      // "YYYY-MM"
  targetAmount  Int
  @@unique([salesPersonId, month])
}

model Lead {
  id              String           @id @default(cuid())
  name            String
  phone           String           @unique
  area            String?
  package         String?
  source          LeadSource
  boothLocation   String?
  connectionType  ConnectionType   @default(HOME)
  salesPersonId   String?
  salesPerson     SalesPerson?     @relation(fields: [salesPersonId], references: [id])
  status          LeadStatus       @default(NEW)
  followUpDate    DateTime?        @db.Date
  calledOn        DateTime?        @db.Date
  value           Int              @default(0)
  entryDate       DateTime         @db.Date
  notes           String?
  followUpHistory FollowUpEvent[]
  customer        Customer?
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  @@index([salesPersonId, entryDate])
  @@index([status])
}

model FollowUpEvent {
  id     String   @id @default(cuid())
  leadId String
  lead   Lead     @relation(fields: [leadId], references: [id], onDelete: Cascade)
  date   DateTime @db.Date
  setOn  DateTime @db.Date
  note   String?
}

model Customer {
  id              String           @id @default(cuid())
  name            String
  phone           String
  area            String?
  package         String?
  connectionType  ConnectionType   @default(HOME)
  bill            Int              @default(0)
  salesPersonId   String?
  salesPerson     SalesPerson?     @relation(fields: [salesPersonId], references: [id])
  joinDate        DateTime         @db.Date
  connStatus      ConnectionStatus @default(ACTIVE)
  notes           String?
  sourceLeadId    String?          @unique
  sourceLead      Lead?            @relation(fields: [sourceLeadId], references: [id])
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  @@index([salesPersonId, joinDate])
  @@index([phone])
}

model Area {
  id   String @id @default(cuid())
  name String @unique
}

model BoothLocation {
  id   String @id @default(cuid())
  name String @unique
}
```

- Run `npx prisma migrate dev --name init` against the `db` service from Task 1's `docker-compose.yml` (start it with `docker compose up -d db` if not already running) to generate and apply the initial migration.
- Write `prisma/seed.ts` (wired to `package.json`'s `prisma.seed` field, runnable via `npx prisma db seed`) that creates, idempotently (safe to re-run):
  - The 3 default roles with `Permission` rows for all 10 `Feature` values:
    - **Admin**: every feature, `view/read/write/delete` all `true`.
    - **Manager**: every feature except `ADMIN_USERS` and `ROLE_MANAGEMENT` gets `view/read/write/delete` all `true`; `ADMIN_USERS` and `ROLE_MANAGEMENT` get all `false` (or simply no Permission row, treated as no-access by the permission-check helper built in Task 5 — pick one convention and note it in your report since Task 5 depends on it).
    - **Sales Agent**: `DASHBOARD, LEADS, FOLLOWUP, CUSTOMERS, SEARCH` get `view/read/write = true, delete = false`; `TEAM, REPORT, EXPORT_IMPORT, ADMIN_USERS, ROLE_MANAGEMENT` get all `false`.
  - One seeded `User`: `username: "admin"`, `name: "Admin"`, `role: Admin`, `mustChangePassword: true`, `passwordHash` = bcrypt hash of `"admin123"` (use `bcryptjs`, installed here even though Task 4 wires up the actual login flow — this task just needs the hash at seed time).
- Verify: `npx prisma studio` (or `npx prisma db seed` output) shows exactly 3 roles with correct permission rows and one admin user with a bcrypt-format `passwordHash` (starts with `$2`).

Depends on Task 1 (needs the `db` service and `.env`).

### Task 3: One-off sample-data bootstrap script

A script — **not** an in-app feature — that loads `reference/inspire-broadband-crm-sample-data (1).xlsx` into the database so local dev and initial deployment have realistic starting data.

- Install `exceljs` (this becomes the shared Excel library for both this script and Task 12's export feature — do not introduce a second Excel library later).
- Write `scripts/seed-from-excel.ts` (run via `tsx scripts/seed-from-excel.ts <path-to-xlsx>`, defaulting to `reference/inspire-broadband-crm-sample-data (1).xlsx` if no arg given) that:
  - Reads the `Sales Team` sheet (columns: `Sales Person, Phone, This Month Target (Tk)`) and upserts a `SalesPerson` per row plus a `SalesTarget` for the current month (`new Date().toISOString().slice(0,7)`) with `targetAmount` from the sheet.
  - Reads the `Leads` sheet (columns: `Added Date, Customer Name, Phone, Area, Package, Lead Source, Connection Type, Sales Person, Status, Follow-up Date, Probable Sale (Tk), Notes`) and creates a `Lead` per row, mapping `Sales Person` (name string) to the `SalesPerson` created above, mapping `Status`/`Lead Source`/`Connection Type` string values to the corresponding Prisma enum values (e.g. `"Walk-in"` → `WALK_IN`, `"Phone Call"` → `PHONE_CALL`, `"Sales Booth"` → `SALES_BOOTH`; write an explicit string→enum lookup table for both `LeadSource` and `LeadStatus` — do not assume `.toUpperCase().replace()` covers every case correctly, verify each of the 8 source values and 6 status values maps correctly).
  - Reads the `Customers` sheet (columns: `Join Date, Customer Name, Phone, Area, Package, Connection Type, Sales Person, Monthly Bill (Tk), Connection Status, Notes`) and creates a `Customer` per row the same way.
  - Also seeds the `Area` table with the distinct `Area` values found across both sheets (dedup'd), so the reference-list feature (Task 9) has starting data.
  - Row-level errors (bad phone format, unmapped status/source string) are logged to stderr with the row number and skipped, not thrown — the script should finish and report a summary (`N leads imported, M skipped`) rather than crashing on the first bad row.
- Verify: run against `reference/inspire-broadband-crm-sample-data (1).xlsx`, confirm via `prisma studio` that 3 SalesPersons, all Leads, and the Customer from the sample file are present with correctly-mapped enum values.

Depends on Task 2 (schema must exist). Does not depend on Task 12 (Excel export) even though both use `exceljs` — this task only reads, Task 12 only writes; no shared code required between them beyond the library choice.

### Task 4: Authentication

Real login backed by hashed passwords, replacing the prototype's plaintext in-browser check.

- Install `next-auth` (Auth.js v5 beta for App Router) and `bcryptjs`.
- Configure a Credentials provider: `authorize({username, password})` looks up `User` by `username`, compares `password` against `passwordHash` with `bcrypt.compare`, returns `{id, name, username, roleId, linkedSalesPersonId, mustChangePassword}` on success or `null` on failure (never leak whether the username or password was wrong — same generic error either way).
- Use JWT session strategy (`session: {strategy: "jwt"}`). The JWT/session callback should carry only `{userId, roleId, linkedSalesPersonId}` — explicitly do **not** cache permission booleans or role name in the token, since Task 5's permission checks must always re-read current permissions from the database (a Role Management edit must take effect immediately, not just at next login).
- Build a login page (`app/login/page.tsx` or route-group equivalent) matching the prototype's login card (`reference/inspire-broadband-crm.html` lines ~1171-1210 for markup/copy reference — bilingual labels, "ভুল Username অথবা Password" error message, the default-admin hint text) styled with Task 1's Tailwind tokens.
- Add a `mustChangePassword` gate: if the logged-in user's `mustChangePassword` is `true`, redirect every route except a dedicated `/change-password` page to it. The change-password action re-hashes the new password, sets `mustChangePassword: false`, and requires the new password to differ from the current one (basic check, not a full password-policy engine).
- Middleware (`middleware.ts`) protects all routes except `/login` and static assets — unauthenticated requests redirect to `/login`.
- Write unit tests for: password hashing round-trip, and that `authorize()` returns `null` (not a throw) for a wrong password and for a nonexistent username.
- Verify manually: log in as `admin`/`admin123`, confirm forced redirect to `/change-password`, change the password, confirm subsequent requests no longer redirect there, log out, log back in with the new password.

Depends on Task 2 (needs the seeded admin `User`).

### Task 5: Scoping and permission-check infrastructure

The shared helpers every later feature task calls into. This task does not build any UI — it builds the two functions everything else depends on.

- `lib/scope.ts`: export `getCurrentUserContext()` — reads the NextAuth session, then loads the full `User` (with `role.permissions` and `linkedSalesPersonId`) from Postgres, wrapped in React's `cache()` so repeated calls within one request/render pass hit the DB once. Export `getScopedWhere(ctx: UserContext): { salesPersonId?: string }` — returns `{ salesPersonId: ctx.linkedSalesPersonId }` when `ctx.linkedSalesPersonId` is set, else `{}`. This is the server-side analog of the prototype's `scopedLeads()/scopedCustomers()/scopedSalesPeople()` (see `reference/inspire-broadband-crm.html` around the `scopedLeads`/`scopedCustomers`/`scopedSalesPeople`/`currentScopeName` functions) — moved from client-side array filtering to a Prisma `where`-clause fragment that gets spread into every Lead/Customer/SalesPerson query.
- `lib/permissions.ts`: export `hasPermission(ctx: UserContext, feature: Feature, action: 'view'|'read'|'write'|'delete'): boolean` (pure function over the already-loaded `ctx.role.permissions`, no I/O) and `requirePermission(ctx: UserContext, feature: Feature, action: ...)` which throws a typed `ForbiddenError` if `hasPermission` is false — callers (built in later tasks) catch this to redirect or return a 403.
- Write unit tests covering: an unlinked user (Admin/Manager) gets `{}` from `getScopedWhere` (sees everything); a linked Sales Agent gets `{salesPersonId: <theirs>}`; `hasPermission` correctly reflects each of the 3 seeded default roles' matrix from Task 2 for a representative sample of feature/action combinations (at minimum: Sales Agent can write Leads but not delete them; Sales Agent has no access to Team or Admin Users; Manager has no access to Role Management; Admin has access to everything).

Depends on Task 2 (Role/Permission/User schema) and Task 4 (session shape). Every task from Task 6 onward imports `getScopedWhere` and (starting Task 10) `requirePermission`.

### Task 6: Leads CRUD

- `lib/validation/lead.ts`: Zod schema — `name` non-empty string; `phone` matching `/^0\d{10}$/` (11 digits total, starts with 0); `source` required, one of the 8 `LeadSource` enum values; `boothLocation` required via `.superRefine` when `source === 'SALES_BOOTH'`, otherwise optional; `connectionType` defaults `'HOME'`; `status` defaults `'NEW'`; `package`, `area`, `salesPersonId`, `followUpDate`, `value`, `notes` all optional.
- `GET /api/leads/check-phone?phone=...&excludeId=...` route handler: scoped lookup (use `getScopedWhere` from Task 5) for an existing Lead with that phone (excluding `excludeId` when editing), returns `{duplicate: boolean, name?, salesPerson?, entryDate?}` — mirrors the prototype's `checkPhoneDuplicate()` behavior of showing the existing lead's name/agent/date.
- A debounced client hook/component calling that endpoint as the user types the phone field, blocking submit on a confirmed duplicate (matches the "warns before Save, blocks on Save" rule from `Lead নিয়ম`).
- Server actions: `createLead`, `updateLead` (includes status transitions), `deleteLead` — each scoped via `getScopedWhere` so a linked user can only read/mutate their own leads (do not add permission checks yet — that's Task 10 — but scoping is a hard requirement now).
- `app/leads/page.tsx`: list view with status filter and the six-stage badge (New/Contacted/Interested/Negotiation/Won/Lost), matching prototype layout/copy at a high level (exact pixel parity is not required yet — Task 13 does the polish pass).
- Lead create/edit form (modal or dedicated route) covering every field above.
- **Do not implement the Won→Customer auto-conversion in this task** — that belongs to Task 7 alongside the Customer model, to keep the two tasks' diffs cleanly separated. `updateLead` should allow setting `status` to `WON` in this task, just without the side effect yet.
- Unit tests: the Zod schema (valid/invalid phone formats, booth-location conditional requirement, default values); the check-phone route handler's scoping (a linked user's check never matches another agent's lead).

Depends on Task 5.

### Task 7: Customers + Won→Customer auto-conversion

- `lib/validation/customer.ts`: Zod schema — same phone rule as leads; `connStatus` defaults `'ACTIVE'`; `connectionType` defaults `'HOME'`; `bill` optional int.
- Server actions: `createCustomer`, `updateCustomer`, `deleteCustomer`, scoped via `getScopedWhere`.
- `app/customers/page.tsx`: list view with the connection-status badge (Active/Inactive/Suspended).
- **Auto-conversion**: extend Task 6's `updateLead` action so that when a status change results in `status === 'WON'`, inside a single `prisma.$transaction`:
  1. Check for an existing `Customer` with the same `name` AND `phone` (not scoped by salesperson — duplicate protection is global, matching the prototype's `state.customers.some(c => c.name===lead.name && c.phone===lead.phone)`).
  2. If none exists, create one: `name, phone, area, package, connectionType, salesPersonId` copied from the lead, `bill: 0` (left for the user to fill in later), `joinDate: today`, `connStatus: 'ACTIVE'`, `sourceLeadId: lead.id`.
  3. If one already exists, do nothing (the lead still gets marked Won, just no duplicate customer).
  This whole check-then-create must be inside the transaction to close the race between two concurrent "mark Won" actions on data that could otherwise both pass the existence check.
- Unit tests: won-lead-creates-customer (happy path); won-lead-with-existing-duplicate-does-not-create-second-customer; concurrent double-mark-as-won only produces one customer (can be tested by directly invoking the action's underlying transaction logic twice in sequence against the same pre-state rather than needing true DB-level concurrency, if a true concurrency test is impractical — describe whichever approach you use in your report).

Depends on Task 6 (extends its `updateLead` action) and Task 5.

### Task 8: Sales Team & targets

- Server actions: `createSalesPerson`, `updateSalesPerson`, `upsertSalesTarget(salesPersonId, month, targetAmount)` (unique on `[salesPersonId, month]`, so this is a true upsert), `deleteSalesPerson`.
- `lib/reporting/achievement.ts`: `computeSpMetrics(salesPersonId, month)` and `computeSpMetricsRange(salesPersonId, from, to)` — port of the prototype's `computeSpMetrics`/`computeSpMetricsRange`/`getTargetForRange` (`reference/inspire-broadband-crm.html`, functions of the same names): `achieved` = sum of `value` over that salesperson's `Lead`s with `status = WON` and `entryDate` in the period; `target` = the month's `SalesTarget.targetAmount` (single-month form) or the sum of `SalesTarget.targetAmount` across every month the `[from, to]` range spans (range form — port the prototype's `monthsBetween()` logic for enumerating spanned months); `achievementPct = target > 0 ? Math.min(100, Math.round(achieved/target*100)) : 0`. This module is pure computation over data already fetched (or via direct Prisma aggregate calls) — it is reused by Task 11's reporting.
- `app/team/page.tsx`: Sales Team list with a month picker, showing each person's target/achieved/won/lost/achievement% for the selected month, and a create/edit form including the per-month target field.
- Unit tests for `computeSpMetrics`/`computeSpMetricsRange`/the month-range-spanning logic — cover a range spanning 3+ months with different targets per month, and the `target === 0` → `achievementPct === 0` edge case (avoid divide-by-zero).

Depends on Task 5 (scoping — Sales Team is itself a `TEAM` feature not visible to Sales Agents once Task 10 lands, but the underlying data/actions are built here).

### Task 9: Areas/Booths, Follow-ups, Search

- Simple CRUD (add/remove only, no edit) for `Area` and `BoothLocation` reference lists, exposed under an Administration section (`app/admin/areas/page.tsx`), used as `<datalist>` suggestions on the Lead form's `area` and `boothLocation` fields (still free-text inputs, not `<select>` — matches "hand-typed, not dropdown" rule from `Lead নিয়ম`).
- `app/followups/page.tsx`: scoped leads where `followUpDate IS NOT NULL AND status NOT IN ('WON','LOST')`, computed `daysLeft = (followUpDate - today)`, sorted ascending (overdue first, i.e. most-negative `daysLeft` first). A "today" summary banner distinguishing calls already logged today (via a `calledOn` field check, see below) from calls still pending today — port the logic in `renderFollowUp()` (`reference/inspire-broadband-crm.html`, ~line 1390) faithfully: it is **not** a filtered "due today or overdue only" list, it shows every open follow-up, just sorted with the banner highlighting today's.
- "Call done" action: sets `Lead.calledOn = today`. "Reschedule" action: updates `Lead.followUpDate` to a new date and appends a `FollowUpEvent{date: newDate, setOn: today, note?}` row (matches the prototype's `followUpHistory` audit trail).
- `app/search/page.tsx` (or a shared search component available from any page): scoped `ILIKE`-based search (Prisma `contains`, `mode: 'insensitive'`) across `Lead.name/phone/area` and `Customer.name/phone/area`, returning both result sets.
- Unit tests: `daysLeft` sort ordering (overdue negative, today zero, future positive) and the today-banner pending/done split logic.

Depends on Task 5 and Task 6 (Follow-ups reads Lead data; Areas/Booths feed the Lead form built in Task 6 — this task adds the datalist wiring to that existing form).

### Task 10: RBAC enforcement + Role Management UI

Retrofits `requirePermission` (built in Task 5) into every action/page from Tasks 6-9, and builds the admin UI for managing roles.

- Add `requirePermission(ctx, Feature.X, 'write'|'delete'|'view'|'read')` calls at the top of every server action created in Tasks 6-9 (create/update actions require `write`; delete actions require `delete`; page-level server components require `view` before rendering, redirecting to a 403/empty state otherwise), matching the feature mapping: Leads→`LEADS`, Follow-ups→`FOLLOWUP`, Customers→`CUSTOMERS`, Sales Team→`TEAM`, Search→`SEARCH`, Areas/Booths→treat as part of an `ADMIN_USERS`-adjacent admin area (use `ADMIN_USERS` permission for the Areas/Booths admin page since the prototype nests it under Administration — note this choice in your report if you pick a different mapping).
- `app/admin/roles/page.tsx`: the feature × permission grid (10 features × 4 checkboxes), a role selector tab strip, an explicit "Save" button (changes are **not** persisted until Save is clicked — matches the `Roles ও Permissions` sheet rule), "+ নতুন Role" button that creates a new role with all permissions off by default, and a delete-role action that is rejected (with a clear error) if it would delete the last remaining role.
- `app/admin/users/page.tsx`: Admin Users CRUD — create/edit a `User` with name/username/password/role/optional-linked-salesperson; password is hashed via `bcryptjs` on save, never displayed or returned in plaintext after creation.
- Unit/integration test: construct a Sales-Agent-role user context linked to SalesPerson A, and assert `requirePermission` throws for `TEAM`/`REPORT`/`ADMIN_USERS`/`ROLE_MANAGEMENT` actions and for `delete` on `LEADS`, while allowing `write` on `LEADS`. Also assert `getScopedWhere` + a real Prisma query against seeded multi-salesperson data (from Task 3's sample import) returns zero rows belonging to SalesPerson B for that context.

Depends on Tasks 5-9 (it modifies their actions/pages) — dispatch this only after Tasks 6-9 are complete.

### Task 11: Reporting

- `lib/reporting/reports.ts`: DB-aggregation implementations (using `prisma.lead.groupBy`/`_sum`/`_count`, and one `$queryRaw` with parameterized `date_trunc('day'|'month'|'year', "entryDate")` for the time-bucketed volume report — Prisma's `groupBy` cannot truncate dates natively) covering every report in `INS CRM Rule.xlsx`'s `Report সংজ্ঞা` sheet:
  - Total leads, Won, Lost, In-progress (`NEW+CONTACTED+INTERESTED+NEGOTIATION` counts summed), Total won sale (`_sum.value` where `status=WON`), Win rate (`won / (won+lost)`, guard divide-by-zero → 0).
  - Status breakdown: count per `LeadStatus`.
  - Lead volume by SalesPerson × time-period (daily/monthly/yearly, via the raw `date_trunc` query), each lead counted exactly once.
  - SalesPerson × Area volume (leads).
  - SalesPerson × Corporate/Home split, for both Leads and Customers (Customers filtered by `joinDate` range, not `entryDate`).
  - Per-salesperson breakdown: total leads/won/lost/target/achieved/achievement% for the selected range — reuse Task 8's `computeSpMetricsRange`, do not reimplement the target/achievement math here.
  - Per-lead-source breakdown: leads/won/achieved per `LeadSource`.
  - "All-time" range helper: `MIN(entryDate)` (scoped) through today.
  All queries must apply `getScopedWhere` and be date-range-filterable (`from`/`to` params).
- `app/dashboard/page.tsx`: the 5 KPI cards (Total leads, Won, Lost, In progress, Total won sale + win rate) and status-breakdown panel.
- `app/report/page.tsx`: filter controls (SalesPerson, Lead Source, from/to date, "all-time" quick button) plus the full breakdown panels listed above.
- Unit tests: for a small seeded/fixture dataset, assert that the sum of the status-breakdown counts equals total leads, and that the sum of the per-salesperson breakdown's `totalLeads` equals total leads for the same filter — the same internal-consistency check the prototype relies on.

Depends on Task 5, Task 8 (reuses its achievement helper), and needs Tasks 6/7 done for there to be Lead/Customer data to report on. Gate this behind `requirePermission(..., Feature.REPORT/DASHBOARD, 'view')` per Task 10's pattern (dispatch Task 11 after Task 10, or add its own permission checks directly using Task 5's `requirePermission` — either ordering works since Task 10 changes Tasks 6-9's files, not this one).

### Task 12: Excel export + JSON backup/restore

- `lib/excel/export.ts`, using `exceljs` (same library as Task 3): builds a 3-sheet workbook — Lead Sheet, Customer Sheet, Sales Person sheet — with columns matching `reference/inspire-broadband-crm.html`'s `exportToExcel()` function (~line 2769): Lead Sheet = `Lead ID, Customer Name, Phone, Area, Package, Lead Source, Sales Person, Status, Follow-up Date, Probable Sale (Tk), Entry Date, Notes, Follow-up History` (the last column as a JSON string of that lead's `FollowUpEvent` rows); Customer Sheet = `Customer ID, Customer Name, Phone, Area, Package, Monthly Bill (Tk), Sales Person, Join Date, Connection Status, Notes`; Sales Person sheet = `Sales Person ID, Name, Phone, Target Month, Monthly Target (Tk), Total Leads, Won, Lost, Achieved (Tk), Achievement %` (reuse Task 8's `computeSpMetrics` for the last 5 columns).
- Route handler (`GET /api/export/excel`) streaming the generated `.xlsx` as a file download, scoped via `getScopedWhere` and gated by `requirePermission(ctx, Feature.EXPORT_IMPORT, 'read')`.
- `lib/backup/json.ts`: `exportFullBackup()` (admin-only — `Feature.EXPORT_IMPORT` or reuse `ADMIN_USERS`, pick one and note it) serializes every table (Leads, Customers, SalesPeople, SalesTargets, Users [excluding passwordHash — never include password hashes in a downloadable backup file], Roles, Permissions, Areas, BoothLocations) to one JSON document; `restoreFromBackup(json)` runs inside a transaction that clears and reloads all tables from that document, rejecting if the JSON doesn't match the expected shape (validate with Zod before touching the DB).
- Route handlers for backup download and restore upload, admin-gated.
- Unit test: round-trip — build a small fixture dataset, `exportFullBackup()`, wipe the tables, `restoreFromBackup()` the exported JSON, assert the data matches (excluding auto-generated timestamps/ids where those legitimately change).

Depends on Task 5, Task 8 (achievement numbers in the export), and Task 10 (permission gating pattern) — can be dispatched any time after Task 8 if you gate it with Task 5's `requirePermission` directly rather than waiting on Task 10's retrofit.

### Task 13: UI/design polish pass

- **Build the navigation shell — currently missing entirely.** `src/app/(protected)/layout.tsx` is a pure auth gate (`{children}`, no chrome); there is no sidebar, no nav links, and no way to reach `/dashboard`, `/leads`, `/followups`, `/customers`, `/team`, `/report`, `/search`, `/admin/areas`, `/admin/roles`, or `/admin/users` except by typing the URL directly. Build the prototype's sidebar layout (`reference/inspire-broadband-crm.html`, search `renderSidebar` — dark `--ink` background, ~220px fixed width, nav items with icons, an "Administration" section grouping Admin Users/Role Management/Areas as sub-items, active-route highlighting, a user/role display with logout in the sidebar footer) as a real Next.js layout component wrapping `(protected)`'s children. **Gate each nav item's visibility by the viewing user's actual permissions** (reuse `hasPermission`/`getCurrentUserContext` from `src/lib/permissions.ts`/`src/lib/scope.ts` — a Sales Agent should not see nav links to Team/Report/Export-Import/Admin Users/Role Management, matching the reference material's own scoped-sidebar behavior) — this also directly fixes the "delete buttons render unconditionally regardless of permission" affordance gap noted in Task 10's review, applied here at the nav level and while sweeping pages in the bullet below.
- Build `components/ui/`: `Button` (primary variant uses `--signal`), `KpiCard`, `StatusBadge` (a proper semantic color mapping for the 6 `LeadStatus` values and 3 `ConnectionStatus` values, derived from the Task 1 token palette — do not copy the prototype's mismatched one-off hexes `New:#3B4C8C, Contacted:#DE9A34, Interested:#C99A0A, Negotiation:#C97A0A, Won:#2E8B57, Lost:#D95B44` verbatim; pick a coherent subset of the actual token palette instead, e.g. reuse `amber`/`coral`/`green`/`signal`/`muted` consistently), `Table` (using `@tanstack/react-table` for sort/filter — replace any ad-hoc table markup from earlier tasks), `Modal`/`Dialog` (Radix Dialog primitive, or `shadcn/ui`'s dialog built on it, for proper focus-trap/keyboard/ESC handling — the prototype's hand-rolled modals lack this).
- Self-host fonts via `next/font/local`: vendor `.woff2` files for Space Grotesk (headings), Inter (UI text), Noto Sans Bengali (bilingual copy) instead of the prototype's Google Fonts CDN `<link>` tags — this app must not depend on external network access at runtime once deployed on-prem.
- Collapse the prototype's ad hoc font-size scatter (11/11.5/12/12.5/13/13.5/14/16px) into a consistent Tailwind type scale (e.g. `xs:12px sm:13px base:14px lg:16px xl:20px 2xl:24px 3xl:32px`), applied consistently across all pages built in Tasks 6-11.
- Run a contrast check on `--muted` (#6D7690) against `--paper` (#FAF8F2) — if it fails WCAG AA for normal text (it is borderline), darken `--muted` slightly and note the adjusted hex in your report; keep every other token as-is.
- Sweep every page built so far (Leads, Customers, Follow-ups, Sales Team, Dashboard, Report, Search, Areas, Roles, Admin Users, login/change-password) to use the new `components/ui/` primitives instead of any inline-styled markup left over from earlier tasks, and to hide (not just leave enabled-but-blocked) any write/delete affordance the viewing user's permissions don't allow, per Task 10's review notes.
- **Wire up UI for Task 12's Excel export / JSON backup / JSON restore endpoints — currently API-only, no UI exists.** In the sidebar footer (per the prototype's menu structure: "Excel-এ Export", "JSON ব্যাকআপ"), add: an Excel-export link/button hitting `GET /api/export/excel` (`Feature.EXPORT_IMPORT` — visible to Admin/Manager, not Sales Agent, consistent with the nav's permission gating above); for Admins only, a JSON-backup download button and a JSON-restore upload control hitting the Task 12 endpoints (`Feature.ADMIN_USERS`-gated). The restore control MUST have an explicit, hard-to-misclick confirmation step before submitting (e.g. a confirmation dialog using the new `Modal`/`Dialog` primitive) — Task 12's review deferred this exact safeguard to whichever task builds the UI, and this is that task. Also surface Task 12's operator-recovery `warning` field (returned when a restored backup doesn't include the current operator's own account) as a visible message after restore, not a silently-dropped API response field.
- Verify: `npm run build` succeeds; manually click through every page **via the new nav** (not by typing URLs) checking for visual consistency, correct permission-based nav-item visibility for at least one Admin and one Sales-Agent-role test login, keyboard-navigable modals (Tab/Shift-Tab stay trapped inside an open modal, Escape closes it), and that Excel export / JSON backup download work end-to-end from the UI (restore is fine to verify by code review + the confirmation-dialog flow, given how destructive an actual test restore is against shared dev data).

Depends on every prior UI-producing task (6-12) since it sweeps their pages — dispatch last among the feature tasks, immediately before Task 14.

### Task 14: Deployment hardening

- Multi-stage `Dockerfile`: builder stage (`node:20-alpine`, installs deps, `prisma generate`, `next build` with `output: 'standalone'` set in `next.config.js`) → runtime stage (slim `node:20-alpine`, copies the standalone output, runs an entrypoint script that executes `prisma migrate deploy` then starts `node server.js`).
- Finalize `docker-compose.yml` (extending Task 1's skeleton) with three services: `app` (the built image, env `DATABASE_URL`/`NEXTAUTH_SECRET`/`NEXTAUTH_URL` from `.env`), `db` (unchanged from Task 1), `proxy` (Caddy, with a `Caddyfile` doing automatic HTTPS for a domain the admin configures — document that a self-signed/internal-CA cert is expected for a pure-LAN deployment, with a note on the config knob for that case).
- `.env.example` updated with `NEXTAUTH_SECRET` (with a comment showing the `openssl rand -base64 32` generation command) and `NEXTAUTH_URL`.
- Backup: document a `pg_dump`-based cron entry (`docker exec <db-container> pg_dump -U ... crm | gzip > backup-$(date +%F).sql.gz`, run via host crontab) with a retention note (e.g. keep last 14 daily dumps), plus a restore procedure (`docker compose down app`, `gunzip -c backup.sql.gz | docker exec -i <db-container> psql -U ... crm`, `docker compose up -d`).
- `docs/DEPLOY.md`: step-by-step at small-IT-admin reading level — install Docker/Docker Compose, clone/copy the repo, `cp .env.example .env` and fill in secrets, `docker compose up -d`, first login as `admin`/`admin123` and immediate forced password change, set up the backup cron, and the update procedure (`git pull && docker compose build app && docker compose up -d` — migrations run automatically via the entrypoint).
- Verify: from a clean checkout (or by tearing down and recreating the local Docker Compose stack, volumes included), follow `docs/DEPLOY.md` literally end-to-end and confirm the app comes up, migrations apply, and the seeded admin can log in.

Depends on Task 13 (needs the finished app to containerize) and effectively on every earlier task being complete.
