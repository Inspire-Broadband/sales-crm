import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ConnectionStatus, ConnectionType, Feature, LeadStatus } from "@/generated/prisma/enums";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";

/**
 * Whole-database JSON backup/restore (Task 12).
 *
 * Unlike `@/lib/excel/export.ts` (scoped per-user, `Feature.EXPORT_IMPORT`),
 * this is a full, unscoped snapshot of every table — every salesperson's
 * data, every User account, every Role/Permission row. That's a
 * meaningfully more sensitive capability than "export my own Leads to a
 * spreadsheet", so it's gated on `Feature.ADMIN_USERS` rather than
 * `Feature.EXPORT_IMPORT`: per `prisma/seed-data.ts`'s `buildRoleDefinitions`,
 * `EXPORT_IMPORT` is granted to both the seeded Admin *and* Manager roles,
 * while `ADMIN_USERS` is Admin-only. A whole-org data dump (and, worse, a
 * restore that wipes and replaces every table) should require the
 * strictly-narrower gate, not the one Managers already have for their own
 * spreadsheet exports. `ADMIN_USERS` is a slight naming mismatch ("backup
 * the whole DB" isn't literally "manage Users"), but it's the only one of
 * the two seeded-Admin-only features that fits an "admin operations"
 * capability rather than the User-management screen specifically — see
 * task-12-report.md for the full reasoning.
 *
 * Like `buildExcelWorkbook`, this module does no permission-checking
 * itself — that's the two Route Handlers' job
 * (`src/app/api/backup/route.ts`, `src/app/api/backup/restore/route.ts`),
 * matching the split every other `queries.ts`/`reports.ts` module in this
 * app already uses.
 */

// ---------------------------------------------------------------------------
// Backup document shape (Zod) — the restore-side contract validated BEFORE
// any database write.
// ---------------------------------------------------------------------------

const roleSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.coerce.date(),
});

const permissionSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  feature: z.enum(Feature),
  view: z.boolean(),
  read: z.boolean(),
  write: z.boolean(),
  delete: z.boolean(),
});

const areaSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const boothLocationSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const leadSourceSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const packageSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const salesPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  createdAt: z.coerce.date(),
});

const salesTargetSchema = z.object({
  id: z.string(),
  salesPersonId: z.string(),
  month: z.string(),
  targetAmount: z.number().int(),
});

const leadSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  area: z.string().nullable(),
  package: z.string().nullable(),
  source: z.string(), // was a fixed enum; now free text (@/lib/leads/constants.ts's doc comment)
  boothLocation: z.string().nullable(),
  connectionType: z.enum(ConnectionType),
  salesPersonId: z.string().nullable(),
  status: z.enum(LeadStatus),
  followUpDate: z.coerce.date().nullable(),
  calledOn: z.coerce.date().nullable(),
  value: z.number().int(),
  entryDate: z.coerce.date(),
  notes: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const followUpEventSchema = z.object({
  id: z.string(),
  leadId: z.string(),
  date: z.coerce.date(),
  setOn: z.coerce.date(),
  note: z.string().nullable(),
});

const customerSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  area: z.string().nullable(),
  package: z.string().nullable(),
  connectionType: z.enum(ConnectionType),
  bill: z.number().int(),
  salesPersonId: z.string().nullable(),
  joinDate: z.coerce.date(),
  connStatus: z.enum(ConnectionStatus),
  notes: z.string().nullable(),
  sourceLeadId: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

/**
 * Deliberately has NO `passwordHash` field — `exportFullBackup` never reads
 * it out of the database in the first place (see its `select` below), so a
 * downloaded backup file can never leak a credential, however it's later
 * stored/shared/lost. `restoreFromBackup` compensates on the way back in —
 * see its doc comment.
 */
const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  roleId: z.string(),
  linkedSalesPersonId: z.string().nullable(),
  mustChangePassword: z.boolean(),
  createdAt: z.coerce.date(),
});

export const BACKUP_VERSION = 1;

export const fullBackupSchema = z.object({
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.coerce.date(),
  roles: z.array(roleSchema),
  permissions: z.array(permissionSchema),
  areas: z.array(areaSchema),
  boothLocations: z.array(boothLocationSchema),
  leadSources: z.array(leadSourceSchema),
  packages: z.array(packageSchema),
  salesPeople: z.array(salesPersonSchema),
  salesTargets: z.array(salesTargetSchema),
  leads: z.array(leadSchema),
  followUpEvents: z.array(followUpEventSchema),
  customers: z.array(customerSchema),
  users: z.array(userSchema),
});

export type FullBackup = z.infer<typeof fullBackupSchema>;

type RoleRow = z.infer<typeof roleSchema>;
type PermissionRow = z.infer<typeof permissionSchema>;
type AreaRow = z.infer<typeof areaSchema>;
type BoothLocationRow = z.infer<typeof boothLocationSchema>;
type LeadSourceRow = z.infer<typeof leadSourceSchema>;
type PackageRow = z.infer<typeof packageSchema>;
type SalesPersonRow = z.infer<typeof salesPersonSchema>;
type SalesTargetRow = z.infer<typeof salesTargetSchema>;
type LeadRow = z.infer<typeof leadSchema>;
type FollowUpEventRow = z.infer<typeof followUpEventSchema>;
type CustomerRow = z.infer<typeof customerSchema>;
type UserRow = z.infer<typeof userSchema>;

// ---------------------------------------------------------------------------
// Injectable DB seam
// ---------------------------------------------------------------------------

/**
 * The subset of a Prisma client (or `prisma.$transaction`'s `tx`) this
 * module needs — same dependency-injection pattern as `AchievementDb`
 * (`@/lib/reporting/achievement.ts`) and `ConvertLeadToCustomerDb`
 * (`@/lib/customers/convert-lead-to-customer.ts`), but load-bearing here
 * for a different reason than usual: `restoreFromBackup`'s job is to
 * **delete every row in every one of these tables**, so
 * `backup.test.ts`'s round-trip test injects a small in-memory fake rather
 * than pointing this at the real (possibly shared, possibly holding real
 * dev/seed data) database the rest of this app's integration tests run
 * against. A real Prisma client (or transaction client) satisfies this
 * interface structurally, so no adapting is needed at the real call sites
 * (the two Route Handlers under `src/app/api/backup/`).
 */
export interface BackupDb {
  role: {
    findMany: () => Promise<RoleRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: RoleRow[] }) => Promise<unknown>;
  };
  permission: {
    findMany: () => Promise<PermissionRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: PermissionRow[] }) => Promise<unknown>;
  };
  area: {
    findMany: () => Promise<AreaRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: AreaRow[] }) => Promise<unknown>;
  };
  boothLocation: {
    findMany: () => Promise<BoothLocationRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: BoothLocationRow[] }) => Promise<unknown>;
  };
  leadSource: {
    findMany: () => Promise<LeadSourceRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: LeadSourceRow[] }) => Promise<unknown>;
  };
  package: {
    findMany: () => Promise<PackageRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: PackageRow[] }) => Promise<unknown>;
  };
  salesPerson: {
    findMany: () => Promise<SalesPersonRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: SalesPersonRow[] }) => Promise<unknown>;
  };
  salesTarget: {
    findMany: () => Promise<SalesTargetRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: SalesTargetRow[] }) => Promise<unknown>;
  };
  lead: {
    findMany: () => Promise<LeadRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: LeadRow[] }) => Promise<unknown>;
  };
  followUpEvent: {
    findMany: () => Promise<FollowUpEventRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: FollowUpEventRow[] }) => Promise<unknown>;
  };
  customer: {
    findMany: () => Promise<CustomerRow[]>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: CustomerRow[] }) => Promise<unknown>;
  };
  user: {
    findMany: (args: { select: Record<string, true> }) => Promise<UserRow[]>;
    /**
     * Unlike `findMany` above, this one is used to read the **real**
     * `passwordHash`/`mustChangePassword` of a single User by id — never
     * for anything that ends up in an exported backup document. Real
     * Prisma's `findUnique({ where: { id } })` with no `select` returns
     * the full row (including `passwordHash`) by default, which is
     * exactly what `restoreFromBackup` needs to preserve the calling
     * operator's own credentials across a restore — see its doc comment.
     */
    findUnique: (args: {
      where: { id: string };
    }) => Promise<{ id: string; passwordHash: string; mustChangePassword: boolean } | null>;
    update: (args: {
      where: { id: string };
      data: { passwordHash: string; mustChangePassword: boolean };
    }) => Promise<unknown>;
    deleteMany: (args: object) => Promise<unknown>;
    createMany: (args: { data: (UserRow & { passwordHash: string; mustChangePassword: boolean })[] }) => Promise<unknown>;
  };
  $transaction: <T>(fn: (tx: BackupDb) => Promise<T>, options?: { timeout?: number; maxWait?: number }) => Promise<T>;
}

/**
 * Generous override for Prisma's default interactive-transaction
 * `timeout` (5000ms — see `@prisma/client`'s `TransactionOptions`).
 * `restoreFromBackup`'s transaction does up to 10 sequential
 * `deleteMany`s followed by up to 10 sequential `createMany`s, each a
 * separate round trip — trivial against `json.test.ts`'s tiny fixture,
 * but the default 5s budget is a real risk once this runs against a
 * production-scale database (thousands of Leads/Customers/
 * FollowUpEvents). 60s is deliberately generous rather than tuned to a
 * measured worst case, since a slow-but-successful restore is vastly
 * preferable to one that aborts partway through purely on a clock.
 */
const RESTORE_TRANSACTION_TIMEOUT_MS = 60_000;

const defaultBackupDb: BackupDb = prisma as unknown as BackupDb;

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/**
 * Serializes every table to one JSON document. Unscoped by design (a
 * backup is a whole-system snapshot, not a per-user export) — callers must
 * gate this behind `Feature.ADMIN_USERS` (see module doc comment above).
 *
 * `users` is fetched with an explicit `select` that omits `passwordHash` —
 * not a post-hoc `delete` on a fetched object, so the hash is never even
 * pulled out of Postgres into this process for a backup.
 *
 * `db` defaults to the real Prisma client; every production call site
 * calls `exportFullBackup()` with no arguments. Tests pass an in-memory
 * fake — see `BackupDb`'s doc comment for why that matters more here than
 * for a typical DI seam in this codebase.
 */
export async function exportFullBackup(db: BackupDb = defaultBackupDb): Promise<FullBackup> {
  const [
    roles,
    permissions,
    areas,
    boothLocations,
    leadSources,
    packages,
    salesPeople,
    salesTargets,
    leads,
    followUpEvents,
    customers,
    users,
  ] = await Promise.all([
    db.role.findMany(),
    db.permission.findMany(),
    db.area.findMany(),
    db.boothLocation.findMany(),
    db.leadSource.findMany(),
    db.package.findMany(),
    db.salesPerson.findMany(),
    db.salesTarget.findMany(),
    db.lead.findMany(),
    db.followUpEvent.findMany(),
    db.customer.findMany(),
    db.user.findMany({
      select: {
        id: true,
        name: true,
        username: true,
        roleId: true,
        linkedSalesPersonId: true,
        mustChangePassword: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    version: BACKUP_VERSION,
    exportedAt: new Date(),
    roles,
    permissions,
    areas,
    boothLocations,
    leadSources,
    packages,
    salesPeople,
    salesTargets,
    leads,
    followUpEvents,
    customers,
    users,
  };
}

// ---------------------------------------------------------------------------
// Restore
// ---------------------------------------------------------------------------

export type RestoreResult =
  | { ok: true; warning?: string }
  | { ok: false; error: string };

export interface RestoreOptions {
  /**
   * The `User.id` of whoever is *calling* `restoreFromBackup` right now —
   * i.e. `ctx.userId` from the authenticated `UserContext` the Route
   * Handler already loaded. When provided, that operator's own
   * `passwordHash`/`mustChangePassword` (as they stood immediately
   * before the restore) are preserved across the restore instead of
   * being force-reset like every other restored User — see
   * `restoreFromBackup`'s "Operator lockout" doc section for why this
   * matters. Omit only for callers that don't have an authenticated
   * operator (e.g. a script) and are fine with every User, including
   * whoever runs it, needing a password reset afterward.
   */
  operatorUserId?: string;
  db?: BackupDb;
}

/**
 * A single unusable placeholder `passwordHash`, shared by every restored
 * User — computed once per `restoreFromBackup` call (not once per user)
 * since `bcrypt` hashing is deliberately slow (~10 rounds, see
 * `@/lib/auth/password.ts`) and there is no meaningful security benefit to
 * N distinct-but-equally-unusable hashes: nobody knows the random
 * plaintext behind any of them, and every restored account is forced
 * through `mustChangePassword` before it can be used again regardless.
 */
async function placeholderPasswordHash(): Promise<string> {
  return hashPassword(randomUUID());
}

/**
 * Restores every table from a backup document produced by
 * `exportFullBackup`, inside one transaction: validates `json` against
 * `fullBackupSchema` FIRST (rejecting malformed input with `{ ok: false }`
 * before touching the database at all — no partial apply-then-fail), then
 * clears and reloads every table.
 *
 * ## id preservation, not regeneration
 *
 * Every id in the restored document is written back *exactly as stored* —
 * `Lead.id`, `SalesPerson.id`, `Role.id`, etc. are never regenerated. This
 * is a deliberate choice, not an oversight:
 *
 * - This is a **full-system snapshot/restore**, not a partial import merged
 *   into existing data. The whole document is internally
 *   foreign-key-consistent by construction (it was dumped straight out of
 *   a single consistent database state) — `Lead.salesPersonId`,
 *   `Customer.sourceLeadId`, `User.roleId`, `Permission.roleId`, etc. all
 *   already point at ids that exist elsewhere in the *same* document.
 *   Preserving ids verbatim preserves every one of those relationships for
 *   free; regenerating ids would require building an old-id → new-id
 *   remapping table for all nine tables and rewriting every foreign key
 *   reference through it — real complexity bought for zero benefit here,
 *   since (unlike an "import a spreadsheet into an existing DB" feature,
 *   which this app deliberately does NOT have — see the plan's "no
 *   general-purpose import" constraint) there is no *other* pre-existing
 *   data this restore needs to avoid colliding with. The tables are wiped
 *   first specifically so id collision is a non-issue.
 * - ids are `cuid()` strings, not auto-increment integers, so there's no
 *   database sequence to reset/reseed after re-inserting explicit ids
 *   (the one wrinkle that usually makes "preserve ids on restore" tricky).
 * - Preserving ids also means a restored system's URLs/bookmarks/external
 *   references to a specific Lead or Customer by id keep working — a
 *   restore is meant to put the system back exactly as it was, including
 *   identity, not spin up a same-content-but-different-identity copy.
 *
 * ## Users: never restore `passwordHash` — EXCEPT the calling operator's own
 *
 * `exportFullBackup` never includes `passwordHash` in the backup (see
 * `userSchema` above), so it isn't available to restore even if this
 * function wanted to reuse it. Every restored `User` gets a fresh, random,
 * unusable placeholder hash (`placeholderPasswordHash`) and
 * `mustChangePassword: true` forced on — the same "admin reset a
 * password" convention `@/lib/admin-users/queries.ts`'s `updateUser`
 * already uses.
 *
 * **Operator lockout.** An earlier version of this function force-reset
 * literally every account, including whoever ran the restore. That's a
 * dead end: the very next request re-reads `mustChangePassword` (now
 * `true` for everyone) and redirects to `/change-password`, which requires
 * `bcrypt.compare(currentPassword, ...)` against the placeholder hash —
 * and nobody knows the random plaintext behind it, since it was generated
 * inline and never surfaced anywhere. Every route that could otherwise fix
 * this (including Admin → Users) sits behind the same `mustChangePassword`
 * gate. Net effect: restoring a backup — the entire point of which is
 * disaster recovery — bricked the app for 100% of accounts, recoverable
 * only via direct database surgery outside the app. A newly-admin-created
 * user isn't actually comparable: *that* placeholder is known, because the
 * creating admin chose and communicated it.
 *
 * The fix: when `options.operatorUserId` is supplied (every real call site
 * does — see the two Route Handlers under `src/app/api/backup/`), this
 * function reads that operator's *actual current* `passwordHash`/
 * `mustChangePassword` from the database as the very first thing inside
 * the transaction — before anything is wiped — and, once every `User` row
 * has been reloaded with the placeholder treatment, overwrites *only that
 * one restored row* back to what the operator already had. Concretely:
 * they're already authenticated (this endpoint is `Feature.ADMIN_USERS`
 * `'write'`-gated), so the hash they just used to log in is "known" in the
 * only sense that matters — they can keep using it. Every *other* restored
 * User still gets the placeholder+forced-reset treatment exactly as
 * before. This means:
 *
 * - The operator keeps access immediately after the restore — no lockout.
 * - They can then use the already-existing Admin Users UI (Task 10's
 *   `updateUser` — an admin-set password change doesn't require knowing
 *   the old one) to set a real new password for every other restored
 *   user, fully recovering the system from inside the app. No DB surgery.
 * - This covers the primary disaster-recovery scenario (restoring onto an
 *   empty/fresh database) as long as the operator is authenticated when
 *   they call restore — which they necessarily are, since the endpoint is
 *   permission-gated.
 *
 * If the restored document doesn't actually contain a `User` row matching
 * `operatorUserId` (e.g. restoring onto a genuinely different, unrelated
 * database where this operator never existed) — there's no row to
 * preserve credentials *onto*, so that operator loses access along with
 * everyone else. This is a real, inherent limitation this fix can't
 * paper over (their own account, as this restore defines the system,
 * simply doesn't exist post-restore), not a bug: the function detects it
 * and returns `{ ok: true, warning: "..." }` instead of silently
 * pretending recovery succeeded, rather than crashing or losing data.
 *
 * ## Delete/insert ordering
 *
 * Deletes run child-table-first, inserts run parent-table-first — by hand,
 * not relying on `onDelete: Cascade` (only some of this schema's relations
 * specify it), so this is correct regardless of each relation's configured
 * referential action:
 *
 * delete:  User → Customer → FollowUpEvent → Lead → SalesTarget →
 *          Permission → SalesPerson → Role → BoothLocation → Area →
 *          Package → LeadSource
 * insert:  Role → Permission → Area → BoothLocation → LeadSource →
 *          Package → SalesPerson → SalesTarget → Lead → FollowUpEvent →
 *          Customer → User
 *
 * `db` defaults to the real Prisma client; every production call site
 * calls `restoreFromBackup(json, { operatorUserId })` with no explicit
 * `db`. Tests pass an in-memory fake (see `BackupDb`'s doc comment)
 * precisely so a round-trip test can exercise this table-wiping logic
 * without wiping a real, possibly-shared database.
 */
export async function restoreFromBackup(
  json: unknown,
  options: RestoreOptions = {},
): Promise<RestoreResult> {
  const { operatorUserId, db = defaultBackupDb } = options;

  const parsed = fullBackupSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: `Invalid backup file: ${parsed.error.message}` };
  }
  const data = parsed.data;

  const placeholderHash = await placeholderPasswordHash();
  let operatorLockedOut = false;

  try {
    await db.$transaction(
      async (tx) => {
        // Capture the calling operator's OWN current credentials before
        // anything is wiped, so they can be restored after the reload —
        // see "Operator lockout" above. Deliberately read as the very
        // first statement in the transaction (not before it starts), so
        // it's part of the same atomic operation as everything else here.
        const operatorBeforeWipe = operatorUserId
          ? await tx.user.findUnique({ where: { id: operatorUserId } })
          : null;

        // --- clear: children before parents -----------------------------
        await tx.user.deleteMany({});
        await tx.customer.deleteMany({});
        await tx.followUpEvent.deleteMany({});
        await tx.lead.deleteMany({});
        await tx.salesTarget.deleteMany({});
        await tx.permission.deleteMany({});
        await tx.salesPerson.deleteMany({});
        await tx.role.deleteMany({});
        await tx.boothLocation.deleteMany({});
        await tx.area.deleteMany({});
        await tx.package.deleteMany({});
        await tx.leadSource.deleteMany({});

        // --- reload: parents before children ------------------------------
        if (data.roles.length > 0) await tx.role.createMany({ data: data.roles });
        if (data.permissions.length > 0) await tx.permission.createMany({ data: data.permissions });
        if (data.areas.length > 0) await tx.area.createMany({ data: data.areas });
        if (data.boothLocations.length > 0) await tx.boothLocation.createMany({ data: data.boothLocations });
        if (data.leadSources.length > 0) await tx.leadSource.createMany({ data: data.leadSources });
        if (data.packages.length > 0) await tx.package.createMany({ data: data.packages });
        if (data.salesPeople.length > 0) await tx.salesPerson.createMany({ data: data.salesPeople });
        if (data.salesTargets.length > 0) await tx.salesTarget.createMany({ data: data.salesTargets });
        if (data.leads.length > 0) await tx.lead.createMany({ data: data.leads });
        if (data.followUpEvents.length > 0) await tx.followUpEvent.createMany({ data: data.followUpEvents });
        if (data.customers.length > 0) await tx.customer.createMany({ data: data.customers });
        if (data.users.length > 0) {
          await tx.user.createMany({
            data: data.users.map((user) => ({
              ...user,
              passwordHash: placeholderHash,
              mustChangePassword: true,
            })),
          });
        }

        if (operatorUserId) {
          const operatorRestored = data.users.some((user) => user.id === operatorUserId);
          if (operatorBeforeWipe && operatorRestored) {
            // Overwrite ONLY the operator's own just-reloaded row back to
            // the credentials they had immediately before the restore —
            // every other restored User keeps the placeholder+forced-reset
            // treatment above.
            await tx.user.update({
              where: { id: operatorUserId },
              data: {
                passwordHash: operatorBeforeWipe.passwordHash,
                mustChangePassword: operatorBeforeWipe.mustChangePassword,
              },
            });
          } else {
            // Either the operator had no User row before the restore
            // (shouldn't happen — they're authenticated, i.e. they DO
            // have one — but handled defensively), or the restored
            // document simply doesn't contain their id at all (e.g.
            // restoring onto an unrelated database). Either way there's
            // no row to preserve credentials onto; this operator will be
            // locked out along with anyone else not covered by this
            // preservation. Not a bug to crash or hide — surfaced as a
            // `warning` on the result below instead.
            operatorLockedOut = true;
          }
        }
      },
      { timeout: RESTORE_TRANSACTION_TIMEOUT_MS },
    );
  } catch (error) {
    // `fullBackupSchema` validates each table's shape/types, but not
    // cross-table referential integrity (e.g. a `User.roleId` that
    // doesn't match any `id` in `roles`) — a schema-valid-but-corrupted
    // document can still fail here on a real Postgres FK constraint, or
    // hit the transaction timeout above. Either way Postgres/Prisma has
    // already rolled the whole transaction back (no partial apply — every
    // `deleteMany`/`createMany` above ran inside the same transaction), so
    // this is exactly as safe as the pre-write Zod rejection above; it
    // just couldn't be caught until the database saw the actual rows.
    // Reported the same clean `{ ok: false }` way rather than left to
    // propagate as an uncaught 500 out of the Route Handler.
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `Restore failed and was rolled back: ${message}` };
  }

  if (operatorLockedOut) {
    return {
      ok: true,
      warning:
        "The restored backup does not include your own user account, so your credentials could not be preserved — you will be logged out and locked out of this restored system. Every other restored user was reset the same way and needs an Admin to set new passwords via Admin → Users.",
    };
  }

  return { ok: true };
}
