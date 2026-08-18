// `src/lib/prisma.ts` reads `process.env.DATABASE_URL` directly and
// Vitest, unlike Next.js dev/build, doesn't load `.env` on its own — every
// other test file never touches the database so this was never needed
// before. Mirrors `prisma/seed.ts`'s own `import "dotenv/config"`.
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LeadSource } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { getScopedWhere } from "@/lib/scope";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";

/**
 * Task 10 item 5's "real Prisma query against seeded multi-salesperson
 * data" requirement — `scope.test.ts` (Task 5) already covers
 * `getScopedWhere`'s pure output shape with hand-built `UserContext`
 * fixtures and no database at all; what's missing, and what this file
 * adds, is running that `where` fragment through an actual `prisma.lead
 * .findMany` against real rows for two different `SalesPerson`s, to prove
 * the scoping actually holds at the query level and not just as a plain
 * object comparison.
 *
 * Requires a reachable Postgres (the same `DATABASE_URL` `npm run dev`/
 * `prisma migrate` use — see `docker-compose.yml`'s `db` service). Seeds
 * its own two `SalesPerson` rows and a handful of `Lead`s under a
 * `beforeAll`/`afterAll` pair rather than depending on whatever the
 * database happens to already contain, so it's reproducible regardless of
 * how much of Task 3's sample import has actually been run against this
 * particular database.
 */
describe("getScopedWhere + a real Prisma query (multi-salesperson scoping)", () => {
  let salesPersonA: { id: string };
  let salesPersonB: { id: string };
  const createdLeadIds: string[] = [];

  beforeAll(async () => {
    salesPersonA = await prisma.salesPerson.create({
      data: { name: "Task 10 Integration Test — Agent A" },
    });
    salesPersonB = await prisma.salesPerson.create({
      data: { name: "Task 10 Integration Test — Agent B" },
    });

    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    const leads = await prisma.$transaction([
      prisma.lead.create({
        data: {
          name: "Task10 IT — A Lead 1",
          phone: "01900000101",
          source: LeadSource.OTHER,
          salesPersonId: salesPersonA.id,
          entryDate: today,
        },
      }),
      prisma.lead.create({
        data: {
          name: "Task10 IT — A Lead 2",
          phone: "01900000102",
          source: LeadSource.OTHER,
          salesPersonId: salesPersonA.id,
          entryDate: today,
        },
      }),
      prisma.lead.create({
        data: {
          name: "Task10 IT — B Lead 1",
          phone: "01900000201",
          source: LeadSource.OTHER,
          salesPersonId: salesPersonB.id,
          entryDate: today,
        },
      }),
      prisma.lead.create({
        data: {
          name: "Task10 IT — B Lead 2",
          phone: "01900000202",
          source: LeadSource.OTHER,
          salesPersonId: salesPersonB.id,
          entryDate: today,
        },
      }),
    ]);
    createdLeadIds.push(...leads.map((lead) => lead.id));
  });

  afterAll(async () => {
    await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    await prisma.salesPerson.deleteMany({
      where: { id: { in: [salesPersonA.id, salesPersonB.id] } },
    });
  });

  it("a linked Sales Agent's scoped query returns zero rows belonging to a different SalesPerson", async () => {
    const agentACtx = contextForRole(ROLE_NAMES.SALES_AGENT, {
      linkedSalesPersonId: salesPersonA.id,
    });

    const rows = await prisma.lead.findMany({
      where: { id: { in: createdLeadIds }, ...getScopedWhere(agentACtx) },
      select: { id: true, salesPersonId: true },
    });

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.salesPersonId === salesPersonA.id)).toBe(true);
    expect(rows.some((row) => row.salesPersonId === salesPersonB.id)).toBe(false);
  });

  it("an unlinked (Admin/Manager) context's scoped query sees rows for both SalesPeople", async () => {
    const adminCtx = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });

    const rows = await prisma.lead.findMany({
      where: { id: { in: createdLeadIds }, ...getScopedWhere(adminCtx) },
      select: { salesPersonId: true },
    });

    const salesPersonIds = new Set(rows.map((row) => row.salesPersonId));
    expect(salesPersonIds.has(salesPersonA.id)).toBe(true);
    expect(salesPersonIds.has(salesPersonB.id)).toBe(true);
  });
});
