// `src/lib/prisma.ts` reads `process.env.DATABASE_URL` directly and Vitest,
// unlike Next.js dev/build, doesn't load `.env` on its own — mirrors
// `src/lib/scope.integration.test.ts`'s same import for the same reason.
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LeadSource } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";
import { searchScoped } from "./queries";

/**
 * Final-review Important finding 7: the Search page used to fetch (and
 * render) full Lead/Customer rows regardless of `LEADS.view`/
 * `CUSTOMERS.view`, only hiding the "দেখুন" link when a permission was
 * missing — so a role holding only `SEARCH.view` (a shipped, supported
 * combination for a custom role) could see every matching customer's name,
 * phone, area, salesperson, and status. The fix adds `includeLeads`/
 * `includeCustomers` options to `searchScoped` so the Search page
 * (`app/(protected)/search/page.tsx`) can omit an entire result set
 * up front, based on that entity's own `view` permission — not merely
 * hide it after fetching.
 *
 * These tests run the real query against real Postgres rows that DO match
 * the search term, to prove `includeLeads: false`/`includeCustomers: false`
 * genuinely suppress the result set rather than just filtering client-side.
 */
describe("searchScoped — includeLeads / includeCustomers (Important finding 7)", () => {
  const uniqueToken = `Finding7Search${Date.now()}`;
  let leadId: string;
  let customerId: string;

  const adminCtx = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });

  beforeAll(async () => {
    const lead = await prisma.lead.create({
      data: {
        name: `${uniqueToken} Lead`,
        phone: "01711111111",
        source: LeadSource.WALK_IN,
        entryDate: new Date("2026-01-01"),
      },
    });
    leadId = lead.id;

    const customer = await prisma.customer.create({
      data: {
        name: `${uniqueToken} Customer`,
        phone: "01722222222",
        joinDate: new Date("2026-01-01"),
      },
    });
    customerId = customer.id;
  });

  afterAll(async () => {
    await prisma.lead.deleteMany({ where: { id: leadId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
  });

  it("returns both Leads and Customers by default (both options omitted)", async () => {
    const result = await searchScoped(adminCtx, uniqueToken);
    expect(result.leads.map((l) => l.id)).toContain(leadId);
    expect(result.customers.map((c) => c.id)).toContain(customerId);
  });

  it("omits Leads entirely when includeLeads is false, even though a matching Lead exists", async () => {
    const result = await searchScoped(adminCtx, uniqueToken, { includeLeads: false });
    expect(result.leads).toEqual([]);
    expect(result.customers.map((c) => c.id)).toContain(customerId);
  });

  it("omits Customers entirely when includeCustomers is false, even though a matching Customer exists", async () => {
    const result = await searchScoped(adminCtx, uniqueToken, { includeCustomers: false });
    expect(result.customers).toEqual([]);
    expect(result.leads.map((l) => l.id)).toContain(leadId);
  });

  it("omits both when a hypothetical SEARCH-only role has neither LEADS.view nor CUSTOMERS.view", async () => {
    const result = await searchScoped(adminCtx, uniqueToken, {
      includeLeads: false,
      includeCustomers: false,
    });
    expect(result).toEqual({ leads: [], customers: [] });
  });
});
