import { prisma } from "@/lib/prisma";
import { getScopedWhere, type UserContext } from "@/lib/scope";

/**
 * All scoped Customers, newest join first. Mirrors `listScopedLeads`
 * (`src/lib/leads/queries.ts`) — an unlinked user (Admin/Manager) sees
 * every Customer, a linked Sales Agent sees only their own.
 *
 * The Customer form's "Sales person" `<select>` reuses
 * `listScopedSalesPeople` from `@/lib/leads/queries` directly rather than a
 * second copy here — it's not Lead-specific, it just lives in the module
 * Task 6 created it in.
 */
export async function listScopedCustomers(ctx: UserContext) {
  return prisma.customer.findMany({
    where: getScopedWhere(ctx),
    include: { salesPerson: { select: { name: true } } },
    orderBy: { joinDate: "desc" },
  });
}

/** A single scoped Customer by id — `null` if it doesn't exist or isn't in `ctx`'s scope. */
export async function getScopedCustomerById(ctx: UserContext, id: string) {
  return prisma.customer.findFirst({
    where: { id, ...getScopedWhere(ctx) },
  });
}
