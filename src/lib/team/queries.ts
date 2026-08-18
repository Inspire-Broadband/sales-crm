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
