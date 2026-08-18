import { describe, expect, it } from "vitest";
import { LeadStatus } from "@/generated/prisma/enums";
import {
  computeSpMetrics,
  computeSpMetricsRange,
  getTargetForRange,
  monthsBetween,
  type AchievementDb,
} from "./achievement";

interface FakeLeadRow {
  salesPersonId: string;
  status: LeadStatus;
  value: number;
  entryDate: Date;
}

interface FakeTargetRow {
  salesPersonId: string;
  month: string;
  targetAmount: number;
}

/**
 * In-memory stand-in for the Prisma subset `AchievementDb` declares —
 * mirrors the fakeDb pattern in
 * `src/lib/customers/convert-lead-to-customer.test.ts`: filters leads/
 * targets exactly the way the real `where` clauses would (scoped by
 * `salesPersonId`, date range, or `month IN (...)`).
 */
function fakeDb(leads: FakeLeadRow[], targets: FakeTargetRow[]): AchievementDb {
  return {
    lead: {
      findMany: async ({ where }) => {
        const { salesPersonId, entryDate } = where;
        return leads
          .filter((l) => l.salesPersonId === salesPersonId)
          .filter((l) => l.entryDate.getTime() >= entryDate.gte.getTime())
          .filter((l) => (entryDate.lt ? l.entryDate.getTime() < entryDate.lt.getTime() : true))
          .filter((l) => (entryDate.lte ? l.entryDate.getTime() <= entryDate.lte.getTime() : true))
          .map((l) => ({ status: l.status, value: l.value }));
      },
    },
    salesTarget: {
      findUnique: async ({ where }) => {
        const { salesPersonId, month } = where.salesPersonId_month;
        const match = targets.find((t) => t.salesPersonId === salesPersonId && t.month === month);
        return match ? { targetAmount: match.targetAmount } : null;
      },
      findMany: async ({ where }) => {
        return targets
          .filter(
            (t) => t.salesPersonId === where.salesPersonId && where.month.in.includes(t.month),
          )
          .map((t) => ({ month: t.month, targetAmount: t.targetAmount }));
      },
    },
  };
}

const SP = "sp-1";

function lead(month: string, day: string, status: LeadStatus, value: number): FakeLeadRow {
  return { salesPersonId: SP, status, value, entryDate: new Date(`${month}-${day}T00:00:00.000Z`) };
}

describe("monthsBetween", () => {
  it("returns a single month for a range entirely within one calendar month", () => {
    expect(
      monthsBetween(new Date("2026-08-03T00:00:00Z"), new Date("2026-08-25T00:00:00Z")),
    ).toEqual(["2026-08"]);
  });

  it("enumerates every month across a multi-month range", () => {
    expect(
      monthsBetween(new Date("2026-06-15T00:00:00Z"), new Date("2026-09-02T00:00:00Z")),
    ).toEqual(["2026-06", "2026-07", "2026-08", "2026-09"]);
  });

  it("rolls over a year boundary correctly (Nov 2026 -> Feb 2027)", () => {
    expect(
      monthsBetween(new Date("2026-11-10T00:00:00Z"), new Date("2027-02-05T00:00:00Z")),
    ).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("returns exactly one month when from === to", () => {
    expect(
      monthsBetween(new Date("2026-08-18T00:00:00Z"), new Date("2026-08-18T00:00:00Z")),
    ).toEqual(["2026-08"]);
  });
});

describe("getTargetForRange", () => {
  it("sums targets across every spanned month, treating a missing month as 0", async () => {
    // Aug set, Sep missing (no row at all), Oct set.
    const db = fakeDb(
      [],
      [
        { salesPersonId: SP, month: "2026-08", targetAmount: 10000 },
        { salesPersonId: SP, month: "2026-10", targetAmount: 5000 },
      ],
    );

    const target = await getTargetForRange(
      db,
      SP,
      new Date("2026-08-01T00:00:00Z"),
      new Date("2026-10-31T00:00:00Z"),
    );

    expect(target).toBe(15000); // 10000 + 0 (Sep) + 5000
  });

  it("returns 0 when the salesperson has no targets set at all", async () => {
    const db = fakeDb([], []);
    const target = await getTargetForRange(
      db,
      SP,
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-01-31T00:00:00Z"),
    );
    expect(target).toBe(0);
  });
});

describe("computeSpMetrics — single month", () => {
  it("counts total/won/lost and sums achieved (Won value) for that month only", async () => {
    const db = fakeDb(
      [
        lead("2026-08", "05", LeadStatus.WON, 1000),
        lead("2026-08", "10", LeadStatus.WON, 2000),
        lead("2026-08", "12", LeadStatus.LOST, 500),
        lead("2026-08", "20", LeadStatus.NEGOTIATION, 300),
        // Different month — must not be counted.
        lead("2026-09", "01", LeadStatus.WON, 9999),
      ],
      [{ salesPersonId: SP, month: "2026-08", targetAmount: 5000 }],
    );

    const m = await computeSpMetrics(db, SP, "2026-08");

    expect(m).toEqual({
      totalLeads: 4,
      won: 2,
      lost: 1,
      achieved: 3000,
      target: 5000,
      achievementPct: 60, // round(3000/5000*100)
      month: "2026-08",
    });
  });

  it("target === 0 (no SalesTarget row) yields achievementPct 0, not NaN/Infinity", async () => {
    const db = fakeDb([lead("2026-08", "05", LeadStatus.WON, 5000)], []);

    const m = await computeSpMetrics(db, SP, "2026-08");

    expect(m.target).toBe(0);
    expect(m.achievementPct).toBe(0);
    expect(Number.isFinite(m.achievementPct)).toBe(true);
  });

  it("target === 0 even with zero achieved (0/0 case) stays 0, not NaN", async () => {
    const db = fakeDb([], []);
    const m = await computeSpMetrics(db, SP, "2026-08");
    expect(m.achieved).toBe(0);
    expect(m.target).toBe(0);
    expect(m.achievementPct).toBe(0);
  });

  it("achievementPct is capped at 100 even when achieved exceeds target", async () => {
    const db = fakeDb(
      [lead("2026-08", "05", LeadStatus.WON, 20000)],
      [{ salesPersonId: SP, month: "2026-08", targetAmount: 5000 }],
    );
    const m = await computeSpMetrics(db, SP, "2026-08");
    expect(m.achievementPct).toBe(100);
  });
});

describe("computeSpMetricsRange — multi-month range", () => {
  it("spans 3+ months with different per-month targets, including a month with none set", async () => {
    const db = fakeDb(
      [
        lead("2026-06", "10", LeadStatus.WON, 4000),
        lead("2026-07", "15", LeadStatus.WON, 3000),
        lead("2026-07", "20", LeadStatus.LOST, 1000),
        lead("2026-08", "01", LeadStatus.WON, 2000),
        lead("2026-08", "28", LeadStatus.NEGOTIATION, 500),
        // Outside the range entirely.
        lead("2026-05", "31", LeadStatus.WON, 99999),
        lead("2026-09", "01", LeadStatus.WON, 99999),
      ],
      [
        { salesPersonId: SP, month: "2026-06", targetAmount: 4000 },
        // 2026-07 deliberately has no SalesTarget row.
        { salesPersonId: SP, month: "2026-08", targetAmount: 6000 },
      ],
    );

    const m = await computeSpMetricsRange(
      db,
      SP,
      new Date("2026-06-01T00:00:00Z"),
      new Date("2026-08-31T00:00:00Z"),
    );

    expect(m.totalLeads).toBe(5);
    expect(m.won).toBe(3);
    expect(m.lost).toBe(1);
    expect(m.achieved).toBe(9000); // 4000 + 3000 + 2000
    expect(m.target).toBe(10000); // 4000 + 0 (July) + 6000
    expect(m.achievementPct).toBe(90); // round(9000/10000*100)
  });

  it("a range within a single month behaves the same as computeSpMetrics for that month", async () => {
    const db = fakeDb(
      [lead("2026-08", "10", LeadStatus.WON, 1500), lead("2026-08", "20", LeadStatus.LOST, 500)],
      [{ salesPersonId: SP, month: "2026-08", targetAmount: 3000 }],
    );

    const monthMetrics = await computeSpMetrics(db, SP, "2026-08");
    const rangeMetrics = await computeSpMetricsRange(
      db,
      SP,
      new Date("2026-08-01T00:00:00Z"),
      new Date("2026-08-31T00:00:00Z"),
    );

    expect(rangeMetrics.totalLeads).toBe(monthMetrics.totalLeads);
    expect(rangeMetrics.won).toBe(monthMetrics.won);
    expect(rangeMetrics.lost).toBe(monthMetrics.lost);
    expect(rangeMetrics.achieved).toBe(monthMetrics.achieved);
    expect(rangeMetrics.target).toBe(monthMetrics.target);
    expect(rangeMetrics.achievementPct).toBe(monthMetrics.achievementPct);
  });

  it("a range spanning a year boundary (Nov 2026 -> Feb 2027) sums targets across the boundary", async () => {
    const db = fakeDb(
      [
        lead("2026-11", "15", LeadStatus.WON, 1000),
        lead("2026-12", "31", LeadStatus.WON, 1000),
        lead("2027-01", "01", LeadStatus.WON, 1000),
        lead("2027-02", "10", LeadStatus.WON, 1000),
      ],
      [
        { salesPersonId: SP, month: "2026-11", targetAmount: 1000 },
        { salesPersonId: SP, month: "2026-12", targetAmount: 1000 },
        { salesPersonId: SP, month: "2027-01", targetAmount: 1000 },
        { salesPersonId: SP, month: "2027-02", targetAmount: 1000 },
      ],
    );

    const m = await computeSpMetricsRange(
      db,
      SP,
      new Date("2026-11-01T00:00:00Z"),
      new Date("2027-02-28T00:00:00Z"),
    );

    expect(m.won).toBe(4);
    expect(m.achieved).toBe(4000);
    expect(m.target).toBe(4000);
    expect(m.achievementPct).toBe(100);
  });

  it("target === 0 across the whole range yields achievementPct 0, not NaN/Infinity", async () => {
    const db = fakeDb([lead("2026-08", "05", LeadStatus.WON, 5000)], []);
    const m = await computeSpMetricsRange(
      db,
      SP,
      new Date("2026-08-01T00:00:00Z"),
      new Date("2026-08-31T00:00:00Z"),
    );
    expect(m.target).toBe(0);
    expect(m.achievementPct).toBe(0);
  });

  it("is scoped by salesPersonId — another salesperson's leads/targets never leak in", async () => {
    const db = fakeDb(
      [
        lead("2026-08", "05", LeadStatus.WON, 1000),
        {
          salesPersonId: "sp-other",
          status: LeadStatus.WON,
          value: 999999,
          entryDate: new Date("2026-08-06"),
        },
      ],
      [
        { salesPersonId: SP, month: "2026-08", targetAmount: 2000 },
        { salesPersonId: "sp-other", month: "2026-08", targetAmount: 999999 },
      ],
    );

    const m = await computeSpMetricsRange(
      db,
      SP,
      new Date("2026-08-01T00:00:00Z"),
      new Date("2026-08-31T00:00:00Z"),
    );

    expect(m.won).toBe(1);
    expect(m.achieved).toBe(1000);
    expect(m.target).toBe(2000);
  });
});
