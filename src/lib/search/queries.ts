import { prisma } from "@/lib/prisma";
import { getScopedWhere, type UserContext } from "@/lib/scope";

/**
 * A single case-insensitive `contains` filter, spread across `name`,
 * `phone`, and `area` — the Postgres/Prisma equivalent of a SQL
 * `ILIKE '%q%'` search across those three columns. Shared between the
 * `Lead` and `Customer` queries below since both models carry the same
 * three fields under the same names.
 */
function nameOrPhoneOrAreaFilter(query: string) {
  const contains = { contains: query, mode: "insensitive" as const };
  return [{ name: contains }, { phone: contains }, { area: contains }];
}

export interface ScopedSearchResults {
  leads: Awaited<ReturnType<typeof searchLeads>>;
  customers: Awaited<ReturnType<typeof searchCustomers>>;
}

function searchLeads(ctx: UserContext, query: string) {
  return prisma.lead.findMany({
    where: { ...getScopedWhere(ctx), OR: nameOrPhoneOrAreaFilter(query) },
    include: { salesPerson: { select: { name: true } } },
    orderBy: { entryDate: "desc" },
  });
}

function searchCustomers(ctx: UserContext, query: string) {
  return prisma.customer.findMany({
    where: { ...getScopedWhere(ctx), OR: nameOrPhoneOrAreaFilter(query) },
    include: { salesPerson: { select: { name: true } } },
    orderBy: { joinDate: "desc" },
  });
}

export interface SearchScopedOptions {
  /** Fetch matching Leads at all. Defaults to `true`. */
  includeLeads?: boolean;
  /** Fetch matching Customers at all. Defaults to `true`. */
  includeCustomers?: boolean;
}

/**
 * Global search across `Lead.name/phone/area` and `Customer.name/phone/area`
 * — the server-side, cross-model counterpart of the prototype's
 * `renderSearch()`/`searchQuery` (`reference/inspire-broadband-crm.html`,
 * ~line 1484), extended to Customers too (the prototype only searched
 * Leads) and to `area` (the prototype only matched name/phone) per this
 * task's brief.
 *
 * Scoped exactly like every other Lead/Customer query in this app
 * (`getScopedWhere(ctx)`): a linked Sales Agent's search only ever matches
 * their own rows, never another agent's.
 *
 * `includeLeads`/`includeCustomers` (default both `true`) let a caller omit
 * an entire result set rather than fetch-then-discard — the Search page
 * (`app/(protected)/search/page.tsx`) passes `false` for whichever of
 * `LEADS.view`/`CUSTOMERS.view` the current role lacks, so a role holding
 * only `SEARCH.view` (a shipped, supported combination for a custom role)
 * never has that entity's rows leave the database, not merely hidden from
 * the rendered page.
 *
 * An empty/whitespace-only `query` returns empty result sets without
 * touching the database — matches the prototype's `q ? ... : []`, and
 * avoids a `contains: ""` filter, which would otherwise match every row.
 */
export async function searchScoped(
  ctx: UserContext,
  query: string,
  options: SearchScopedOptions = {},
): Promise<ScopedSearchResults> {
  const { includeLeads = true, includeCustomers = true } = options;
  const trimmed = query.trim();
  if (!trimmed) {
    return { leads: [], customers: [] };
  }

  const [leads, customers] = await Promise.all([
    includeLeads ? searchLeads(ctx, trimmed) : Promise.resolve([]),
    includeCustomers ? searchCustomers(ctx, trimmed) : Promise.resolve([]),
  ]);

  return { leads, customers };
}
