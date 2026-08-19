import { prisma } from "@/lib/prisma";
import type { UserContext } from "@/lib/scope";

/**
 * Row-level scoping for `SalesPerson` itself — server-side analog of the
 * prototype's `scopedSalesPeople()` (`reference/inspire-broadband-crm.html`).
 *
 * `SalesPerson` isn't "owned by" a salesperson the way a `Lead`/`Customer`
 * is (there's no `salesPersonId` column on it — the row *is* the
 * salesperson), so this can't reuse `getScopedWhere` from `@/lib/scope`
 * (which filters by the `salesPersonId` field). Instead it filters by `id`
 * directly: an unlinked user (Admin/Manager) sees the whole roster; a
 * linked Sales Agent sees only the one `SalesPerson` row that is
 * themselves — never a teammate's.
 *
 * `@/lib/leads/queries.ts`'s `listScopedSalesPeople` already implements
 * exactly this same `id`-based rule for the Lead/Customer forms' "Sales
 * person" `<select>` (a `{id, name}`-only projection) — this module's
 * `listScopedSalesPeopleWithMetrics`/`getScopedSalesPersonById` below cover
 * the Team page's richer needs (phone, targets) using the same scoping
 * rule, not a different one.
 */
export function scopedSalesPersonWhere(ctx: UserContext) {
  return ctx.linkedSalesPersonId ? { id: ctx.linkedSalesPersonId } : {};
}

/**
 * Does `id` fall inside `ctx`'s scope? `true` for an unlinked user
 * (Admin/Manager — no restriction) or for a linked Sales Agent asking
 * about their own id; `false` for a linked Sales Agent asking about any
 * other id.
 *
 * Deliberately **not** implemented as `{ id, ...scopedSalesPersonWhere(ctx) }`
 * spread into a Prisma `where` — both sides use the field name `id` (since,
 * unlike `Lead`/`Customer`, a `SalesPerson` *is* identified by the same
 * `id` the scoping rule filters on), so a later object-spread key silently
 * clobbers the earlier literal one:
 * `{ id: "other-id", ...{ id: "own-id" } }` collapses to just
 * `{ id: "own-id" }` in plain JS. That would make a linked agent's lookup
 * of a *different* id silently resolve to (or update) their *own* row
 * instead of correctly matching nothing — not a cross-agent data leak, but
 * still wrong (a 404 turning into "here's your own data" is confusing and
 * breaks the "not found vs. out of scope look identical" contract every
 * other scoped lookup in this app relies on). This helper sidesteps the
 * collision entirely by doing the comparison in plain TypeScript before any
 * query runs, rather than composing two `where`-clause fragments that
 * happen to share a key name.
 */
export function scopedSalesPersonIdMatches(ctx: UserContext, id: string): boolean {
  return !ctx.linkedSalesPersonId || ctx.linkedSalesPersonId === id;
}

/**
 * May `ctx` create/update/delete `SalesPerson` records or upsert
 * `SalesTarget` rows — for *any* id, including their own?
 *
 * Per the prototype's `renderTeam()` (`reference/inspire-broadband-crm.html`,
 * ~line 1731), a linked Sales Agent gets **zero** write access to the
 * roster, not even to their own row: the edit-sp/delete-sp icons are
 * hidden by the exact same `${scope ? '' : ...}` conditional that hides
 * the add-sp button —
 *
 * ```js
 * ${scope ? '' : `
 * <div class="row-actions">
 *   <button data-action="edit-sp" ...>...</button>
 *   <button data-action="delete-sp" ...>...</button>
 * </div>
 * `}
 * ```
 *
 * — and there is no separate UI path to `spModal`/`saveSp()` for a scoped
 * user at all. So, unlike `Lead`/`Customer` (where a linked agent freely
 * writes their *own* rows), writing a `SalesPerson`/`SalesTarget` is
 * Admin/Manager-only, full stop. A linked agent still *reads* their own
 * row (`scopedSalesPersonWhere`/`scopedSalesPersonIdMatches`, above) —
 * only writes are gated here.
 */
export function canManageSalesPeople(ctx: UserContext): boolean {
  return !ctx.linkedSalesPersonId;
}

/**
 * All scoped `SalesPerson` rows (whole roster for an unlinked Admin/
 * Manager, just themselves for a linked Sales Agent) with every target
 * they've ever had, newest name first — the source list the Team page maps
 * through `computeSpMetrics`/`computeSpMetricsRange` (`@/lib/reporting/achievement`)
 * for the currently-selected period.
 */
export async function listScopedSalesPeople(ctx: UserContext) {
  return prisma.salesPerson.findMany({
    where: scopedSalesPersonWhere(ctx),
    include: { targets: { orderBy: { month: "desc" } } },
    orderBy: { name: "asc" },
  });
}

/**
 * A single scoped `SalesPerson` by id — `null` if it doesn't exist or isn't
 * in `ctx`'s scope. Uses `scopedSalesPersonIdMatches` (see its doc comment)
 * rather than spreading `scopedSalesPersonWhere(ctx)` alongside a literal
 * `id`, to avoid the two same-named keys colliding.
 */
export async function getScopedSalesPersonById(ctx: UserContext, id: string) {
  if (!scopedSalesPersonIdMatches(ctx, id)) return null;

  return prisma.salesPerson.findFirst({
    where: { id },
    include: { targets: { orderBy: { month: "desc" } } },
  });
}

/**
 * The set of `SalesPerson` ids that currently have at least one `User`
 * linked to them (`User.linkedSalesPersonId`) — used by the Team page to
 * disable/explain the delete control for a row whose deletion would
 * silently un-scope a still-active login (see `deleteSalesPerson` in
 * `./actions.ts` for the server-side guard this UI hint mirrors;
 * `User.linkedSalesPersonId` is `ON DELETE SET NULL`, and a `null`
 * `linkedSalesPersonId` reads as "unrestricted" in `getScopedWhere`
 * (`@/lib/scope.ts`), so deleting a linked `SalesPerson` out from under a
 * live account would promote that account from "sees only their own data"
 * to "sees everything").
 */
export async function salesPersonIdsWithLinkedUsers(): Promise<Set<string>> {
  const rows = await prisma.user.findMany({
    where: { linkedSalesPersonId: { not: null } },
    select: { linkedSalesPersonId: true },
  });
  return new Set(rows.map((row) => row.linkedSalesPersonId as string));
}

/**
 * Does any `User` currently link to this one `SalesPerson`? The
 * single-id counterpart of `salesPersonIdsWithLinkedUsers` above — used by
 * `deleteSalesPerson`'s (`./actions.ts`) server-side guard, which is the
 * one that actually matters (never trust the client-side
 * `salesPersonIdsWithLinkedUsers`-driven `disabledReason` hint alone).
 */
export async function hasLinkedUser(salesPersonId: string): Promise<boolean> {
  const count = await prisma.user.count({ where: { linkedSalesPersonId: salesPersonId } });
  return count > 0;
}

/**
 * Every `SalesPerson`, unscoped — the "link to a Sales person" `<select>`
 * on the Admin Users form (`src/app/(protected)/admin/users/`). Unlike
 * every other `SalesPerson` read in this app, this is deliberately not
 * scoped by `ctx.linkedSalesPersonId`: Admin Users management should
 * always offer the full roster to link a new/edited account to, regardless
 * of whether the managing user themselves happens to be linked (an
 * ADMIN_USERS-capable custom role could, in principle, also carry a
 * `linkedSalesPersonId`, even though the three seeded default roles never
 * combine the two).
 */
export async function listAllSalesPeopleOptions() {
  return prisma.salesPerson.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
