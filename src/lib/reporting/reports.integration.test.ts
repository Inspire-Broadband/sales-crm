// Requires a reachable Postgres (same DATABASE_URL as `npm run dev` /
// `prisma migrate` — see docker-compose.yml's `db` service), same pattern
// as `src/lib/scope.integration.test.ts` / `src/lib/roles/queries.integration.test.ts`.
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConnectionType, LeadSource, LeadStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";
import {
  getAllTimeRange,
  getAreaVolumePivot,
  getCustomerConnTypeVolumePivot,
  getLeadConnTypeVolumePivot,
  getLeadKpis,
  getLeadSourceBreakdown,
  getLeadVolumePivot,
  getSalesPersonBreakdown,
  getStatusBreakdown,
  summarizeLeadKpis,
} from "./reports";

/**
 * Task 11's fixture-based internal-consistency checks (the same guarantee
 * the prototype's own report panels advertise via their "যাচাই: ..." notes
 * — see `reference/inspire-broadband-crm.html`'s `renderReport`): the sum
 * of the status-breakdown counts must equal Total leads, and the sum of
 * the per-salesperson breakdown's `totalLeads` must equal Total leads for
 * the same filter. This file seeds two real `SalesPerson`s and a small,
 * deliberately-dated (1999 — far outside any real/manual data range) set
 * of `Lead`/`Customer` rows so every assertion is exact regardless of
 * whatever else happens to be in this shared dev database.
 */
describe("reports.ts — real Postgres, fixture dataset", () => {
  let alpha: { id: string };
  let beta: { id: string };
  const createdLeadIds: string[] = [];
  const createdCustomerIds: string[] = [];

  // Entry dates: distinct 1999 range, guaranteed not to collide with any
  // real seed/import data (which is dated around the app's actual usage).
  const ENTRY_FROM = new Date("1999-01-01T00:00:00.000Z");
  const ENTRY_TO = new Date("1999-01-10T00:00:00.000Z");
  const day = (d: string) => new Date(`1999-01-${d}T00:00:00.000Z`);

  // Join dates: a *different* 1999 range, so a bug that reused `entryDate`
  // filtering for the Customer split would show up as a count mismatch.
  const JOIN_FROM = new Date("1999-02-01T00:00:00.000Z");
  const JOIN_TO = new Date("1999-02-10T00:00:00.000Z");
  const joinDay = (d: string) => new Date(`1999-02-${d}T00:00:00.000Z`);

  beforeAll(async () => {
    alpha = await prisma.salesPerson.create({ data: { name: "Task11 IT — SP Alpha" } });
    beta = await prisma.salesPerson.create({ data: { name: "Task11 IT — SP Beta" } });

    const leads = await prisma.$transaction([
      // Alpha: 5 leads — 1 NEW, 1 CONTACTED, 2 WON (15000 + 8000), 1 LOST.
      prisma.lead.create({
        data: {
          name: "T11 A1", phone: "01911100001", source: LeadSource.FACEBOOK, area: "Mirpur",
          connectionType: ConnectionType.HOME, salesPersonId: alpha.id, status: LeadStatus.NEW,
          entryDate: day("01"),
        },
      }),
      prisma.lead.create({
        data: {
          name: "T11 A2", phone: "01911100002", source: LeadSource.REFERRAL, area: "Dhanmondi",
          connectionType: ConnectionType.HOME, salesPersonId: alpha.id, status: LeadStatus.CONTACTED,
          entryDate: day("01"),
        },
      }),
      prisma.lead.create({
        data: {
          name: "T11 A3", phone: "01911100003", source: LeadSource.FACEBOOK, area: "Mirpur",
          connectionType: ConnectionType.CORPORATE, salesPersonId: alpha.id, status: LeadStatus.WON,
          value: 15000, entryDate: day("02"),
        },
      }),
      prisma.lead.create({
        data: {
          name: "T11 A4", phone: "01911100004", source: LeadSource.WALK_IN, area: "Mirpur",
          connectionType: ConnectionType.HOME, salesPersonId: alpha.id, status: LeadStatus.WON,
          value: 8000, entryDate: day("03"),
        },
      }),
      prisma.lead.create({
        data: {
          name: "T11 A5", phone: "01911100005", source: LeadSource.REFERRAL, area: "Dhanmondi",
          connectionType: ConnectionType.HOME, salesPersonId: alpha.id, status: LeadStatus.LOST,
          entryDate: day("03"),
        },
      }),
      // Beta: 3 leads — 1 NEW, 1 WON (20000), 1 LOST.
      prisma.lead.create({
        data: {
          name: "T11 B1", phone: "01911100006", source: LeadSource.WEBSITE, area: "Mohammadpur",
          connectionType: ConnectionType.HOME, salesPersonId: beta.id, status: LeadStatus.NEW,
          entryDate: day("01"),
        },
      }),
      prisma.lead.create({
        data: {
          name: "T11 B2", phone: "01911100007", source: LeadSource.WEBSITE, area: "Mohammadpur",
          connectionType: ConnectionType.CORPORATE, salesPersonId: beta.id, status: LeadStatus.WON,
          value: 20000, entryDate: day("02"),
        },
      }),
      prisma.lead.create({
        data: {
          name: "T11 B3", phone: "01911100008", source: LeadSource.VISIT, area: "Mohammadpur",
          connectionType: ConnectionType.HOME, salesPersonId: beta.id, status: LeadStatus.LOST,
          entryDate: day("04"),
        },
      }),
    ]);
    createdLeadIds.push(...leads.map((l) => l.id));

    const customers = await prisma.$transaction([
      prisma.customer.create({
        data: {
          name: "T11 C-Alpha-1", phone: "01911200001", connectionType: ConnectionType.CORPORATE,
          salesPersonId: alpha.id, joinDate: joinDay("01"),
        },
      }),
      prisma.customer.create({
        data: {
          name: "T11 C-Alpha-2", phone: "01911200002", connectionType: ConnectionType.HOME,
          salesPersonId: alpha.id, joinDate: joinDay("02"),
        },
      }),
      prisma.customer.create({
        data: {
          name: "T11 C-Beta-1", phone: "01911200003", connectionType: ConnectionType.CORPORATE,
          salesPersonId: beta.id, joinDate: joinDay("03"),
        },
      }),
    ]);
    createdCustomerIds.push(...customers.map((c) => c.id));
  });

  afterAll(async () => {
    await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    await prisma.salesPerson.deleteMany({ where: { id: { in: [alpha.id, beta.id] } } });
  });

  const admin = () => contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });

  describe("getStatusBreakdown / getLeadKpis — per-salesperson filter", () => {
    it("Alpha: breakdown counts sum to totalLeads, and the KPI numbers match the fixture exactly", async () => {
      const filters = { salesPersonId: alpha.id, from: ENTRY_FROM, to: ENTRY_TO };
      const breakdown = await getStatusBreakdown(admin(), filters);
      const kpis = await getLeadKpis(admin(), filters);

      const sumOfCounts = breakdown.reduce((sum, row) => sum + row.count, 0);
      expect(sumOfCounts).toBe(kpis.totalLeads);
      expect(kpis.totalLeads).toBe(5);
      expect(kpis.won).toBe(2);
      expect(kpis.lost).toBe(1);
      expect(kpis.inProgress).toBe(2);
      expect(kpis.totalWonSale).toBe(23000);
      expect(kpis.winRate).toBe(67); // round(2 / (2+1) * 100)

      // getLeadKpis must agree with summarizeLeadKpis run over the same breakdown.
      expect(kpis).toEqual(summarizeLeadKpis(breakdown));
    });

    it("Beta: breakdown counts sum to totalLeads", async () => {
      const filters = { salesPersonId: beta.id, from: ENTRY_FROM, to: ENTRY_TO };
      const breakdown = await getStatusBreakdown(admin(), filters);
      const kpis = await getLeadKpis(admin(), filters);

      expect(breakdown.reduce((sum, row) => sum + row.count, 0)).toBe(kpis.totalLeads);
      expect(kpis.totalLeads).toBe(3);
      expect(kpis.won).toBe(1);
      expect(kpis.lost).toBe(1);
      expect(kpis.totalWonSale).toBe(20000);
    });
  });

  describe("getSalesPersonBreakdown — sums to the same total as getLeadKpis for the same filter", () => {
    it("across the whole (unfiltered-by-sp) admin scope, restricted to the fixture's 1999 date range", async () => {
      const kpis = await getLeadKpis(admin(), { from: ENTRY_FROM, to: ENTRY_TO });
      const spBreakdown = await getSalesPersonBreakdown(admin(), ENTRY_FROM, ENTRY_TO);

      const sumOfSpTotals = spBreakdown.reduce((sum, row) => sum + row.totalLeads, 0);
      // Every fixture lead is assigned to Alpha or Beta (no unassigned
      // leads in this range), so the per-salesperson sum must exactly
      // equal Total leads for the same filter — the item-11 consistency
      // check. This also implicitly proves no *other* salesperson in the
      // DB has a lead dated in this 1999 window.
      expect(sumOfSpTotals).toBe(kpis.totalLeads);
      expect(kpis.totalLeads).toBe(8);

      const alphaRow = spBreakdown.find((r) => r.salesPersonId === alpha.id);
      const betaRow = spBreakdown.find((r) => r.salesPersonId === beta.id);
      expect(alphaRow?.totalLeads).toBe(5);
      expect(alphaRow?.won).toBe(2);
      expect(alphaRow?.achieved).toBe(23000);
      expect(betaRow?.totalLeads).toBe(3);
    });

    it("reuses computeSpMetricsRange's own achievementPct guard: no target set -> 0%, not NaN", async () => {
      const spBreakdown = await getSalesPersonBreakdown(admin(), ENTRY_FROM, ENTRY_TO, {
        salesPersonId: alpha.id,
      });
      expect(spBreakdown).toHaveLength(1);
      expect(spBreakdown[0].target).toBe(0);
      expect(spBreakdown[0].achievementPct).toBe(0);
    });
  });

  describe("scoping — a linked Sales Agent's filter can never widen past their own scope", () => {
    it("Alpha-linked agent passing filters.salesPersonId = Beta still only sees Alpha's 5 leads", async () => {
      const agentAlpha = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: alpha.id });

      const kpis = await getLeadKpis(agentAlpha, {
        salesPersonId: beta.id, // attempted scope-escape
        from: ENTRY_FROM,
        to: ENTRY_TO,
      });

      expect(kpis.totalLeads).toBe(5); // Alpha's count, not Beta's 3 and not the 8 combined
    });
  });

  describe("getLeadVolumePivot (date_trunc raw SQL) — every lead counted exactly once", () => {
    it("daily grand total equals Total leads for the same filter", async () => {
      const filters = { salesPersonId: alpha.id, from: ENTRY_FROM, to: ENTRY_TO };
      const [pivot, kpis] = await Promise.all([
        getLeadVolumePivot(admin(), "day", filters),
        getLeadKpis(admin(), filters),
      ]);
      expect(pivot.grandTotal).toBe(kpis.totalLeads);
      expect(pivot.grandTotal).toBe(5);
    });

    it("monthly granularity buckets every 1999-01 lead into a single period row", async () => {
      const filters = { salesPersonId: alpha.id, from: ENTRY_FROM, to: ENTRY_TO };
      const pivot = await getLeadVolumePivot(admin(), "month", filters);
      expect(pivot.rows).toHaveLength(1);
      expect(pivot.rows[0].key).toBe("1999-01");
      expect(pivot.rows[0].total).toBe(5);
    });

    it("is scoped and date-filtered: Beta's leads never appear in Alpha's pivot", async () => {
      const pivot = await getLeadVolumePivot(admin(), "day", {
        salesPersonId: alpha.id,
        from: ENTRY_FROM,
        to: ENTRY_TO,
      });
      expect(pivot.columns.map((c) => c.name)).not.toContain("Task11 IT — SP Beta");
    });
  });

  describe("getAreaVolumePivot — SalesPerson x Area, every lead counted exactly once", () => {
    it("grand total equals Total leads for the same filter", async () => {
      const filters = { salesPersonId: alpha.id, from: ENTRY_FROM, to: ENTRY_TO };
      const [pivot, kpis] = await Promise.all([
        getAreaVolumePivot(admin(), filters),
        getLeadKpis(admin(), filters),
      ]);
      expect(pivot.grandTotal).toBe(kpis.totalLeads);
      // Mirpur: A1, A3, A4 = 3; Dhanmondi: A2, A5 = 2.
      const mirpur = pivot.rows.find((r) => r.label === "Mirpur");
      const dhanmondi = pivot.rows.find((r) => r.label === "Dhanmondi");
      expect(mirpur?.total).toBe(3);
      expect(dhanmondi?.total).toBe(2);
    });
  });

  describe("getLeadConnTypeVolumePivot — SalesPerson x Corporate/Home (Leads, entryDate)", () => {
    it("grand total equals Total leads; Corporate/Home split matches the fixture", async () => {
      const filters = { salesPersonId: alpha.id, from: ENTRY_FROM, to: ENTRY_TO };
      const pivot = await getLeadConnTypeVolumePivot(admin(), filters);
      expect(pivot.grandTotal).toBe(5);
      const corporate = pivot.rows.find((r) => r.key === ConnectionType.CORPORATE);
      const home = pivot.rows.find((r) => r.key === ConnectionType.HOME);
      expect(corporate?.total).toBe(1); // A3
      expect(home?.total).toBe(4); // A1, A2, A4, A5
    });
  });

  describe("getCustomerConnTypeVolumePivot — filtered by joinDate, NOT entryDate", () => {
    it("grand total counts only Customers, using the joinDate range, not the entryDate range", async () => {
      // Using the Lead ENTRY_FROM/TO range here should find zero Customers,
      // since Customer.joinDate for these fixtures is in Feb (JOIN_*), not
      // Jan (ENTRY_*) — proves the function reads joinDate, not entryDate.
      const wrongRangePivot = await getCustomerConnTypeVolumePivot(admin(), {
        salesPersonId: alpha.id,
        from: ENTRY_FROM,
        to: ENTRY_TO,
      });
      expect(wrongRangePivot.grandTotal).toBe(0);

      const correctRangePivot = await getCustomerConnTypeVolumePivot(admin(), {
        salesPersonId: alpha.id,
        from: JOIN_FROM,
        to: JOIN_TO,
      });
      expect(correctRangePivot.grandTotal).toBe(2);
      const corporate = correctRangePivot.rows.find((r) => r.key === ConnectionType.CORPORATE);
      const home = correctRangePivot.rows.find((r) => r.key === ConnectionType.HOME);
      expect(corporate?.total).toBe(1);
      expect(home?.total).toBe(1);
    });
  });

  describe("getLeadSourceBreakdown — leads/won/achieved per LeadSource", () => {
    it("sums to Total leads for the same filter, across all 8 sources", async () => {
      const filters = { salesPersonId: alpha.id, from: ENTRY_FROM, to: ENTRY_TO };
      const [breakdown, kpis] = await Promise.all([
        getLeadSourceBreakdown(admin(), filters),
        getLeadKpis(admin(), filters),
      ]);
      expect(breakdown).toHaveLength(8); // all LeadSource values always present
      const sumOfTotals = breakdown.reduce((sum, row) => sum + row.totalLeads, 0);
      expect(sumOfTotals).toBe(kpis.totalLeads);

      const facebook = breakdown.find((r) => r.source === LeadSource.FACEBOOK);
      expect(facebook?.totalLeads).toBe(2); // A1, A3
      expect(facebook?.won).toBe(1); // A3
      expect(facebook?.achieved).toBe(15000);
    });
  });

  describe("getAllTimeRange — MIN(entryDate) through today, scoped", () => {
    it("returns the fixture's earliest entryDate for a scoped salesperson", async () => {
      const range = await getAllTimeRange(admin(), { salesPersonId: alpha.id });
      expect(range.from.toISOString().slice(0, 10)).toBe("1999-01-01");
    });

    it("falls back to today when the scoped salesperson has zero leads", async () => {
      const empty = await prisma.salesPerson.create({ data: { name: "Task11 IT — SP Empty" } });
      try {
        const range = await getAllTimeRange(admin(), { salesPersonId: empty.id });
        expect(range.from.getTime()).toBe(range.to.getTime());
      } finally {
        await prisma.salesPerson.delete({ where: { id: empty.id } });
      }
    });
  });
});
