import type { LeadStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { getScopedWhere, type UserContext } from "@/lib/scope";
import { LEAD_STATUS_ORDER } from "./constants";

/**
 * The `SalesPerson` options for the Lead form's "Sales person" `<select>`.
 * Server-side analog of the prototype's `scopedSalesPeople()`
 * (`reference/inspire-broadband-crm.html`): an unlinked user (Admin/
 * Manager) sees every Sales Person; a linked Sales Agent sees only
 * themselves. Uses `ctx.linkedSalesPersonId` directly (not
 * `getScopedWhere`, which filters by `salesPersonId` — the wrong field
 * here, since `SalesPerson` rows are identified by `id`, not
 * `salesPersonId`).
 */
export async function listScopedSalesPeople(ctx: UserContext) {
  return prisma.salesPerson.findMany({
    where: ctx.linkedSalesPersonId ? { id: ctx.linkedSalesPersonId } : {},
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export async function listScopedLeads(ctx: UserContext, status?: LeadStatus | "all") {
  return prisma.lead.findMany({
    where: {
      ...getScopedWhere(ctx),
      ...(status && status !== "all" ? { status } : {}),
    },
    include: { salesPerson: { select: { name: true } } },
    orderBy: { entryDate: "desc" },
  });
}

/** Per-status counts (for the status filter's "(count)" labels), scoped like every other Lead query. */
export async function countScopedLeadsByStatus(
  ctx: UserContext,
): Promise<Record<LeadStatus, number>> {
  const grouped = await prisma.lead.groupBy({
    by: ["status"],
    where: getScopedWhere(ctx),
    _count: { _all: true },
  });

  const counts = Object.fromEntries(LEAD_STATUS_ORDER.map((status) => [status, 0])) as Record<
    LeadStatus,
    number
  >;
  for (const row of grouped) {
    counts[row.status] = row._count._all;
  }
  return counts;
}

/** A single scoped Lead by id — `null` if it doesn't exist or isn't in `ctx`'s scope. */
export async function getScopedLeadById(ctx: UserContext, id: string) {
  return prisma.lead.findFirst({
    where: { id, ...getScopedWhere(ctx) },
  });
}
