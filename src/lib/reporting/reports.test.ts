import { describe, expect, it } from "vitest";
import { LeadStatus } from "@/generated/prisma/enums";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";
import {
  buildLeadVolumePivot,
  getLeadVolumeRows,
  summarizeLeadKpis,
  type LeadVolumeRow,
  type StatusBreakdownRow,
} from "./reports";

/** All 6 statuses at zero — a convenient base for tests that only care about a couple of them. */
function emptyBreakdown(): StatusBreakdownRow[] {
  return [
    { status: LeadStatus.NEW, count: 0, valueSum: 0 },
    { status: LeadStatus.CONTACTED, count: 0, valueSum: 0 },
    { status: LeadStatus.INTERESTED, count: 0, valueSum: 0 },
    { status: LeadStatus.NEGOTIATION, count: 0, valueSum: 0 },
    { status: LeadStatus.WON, count: 0, valueSum: 0 },
    { status: LeadStatus.LOST, count: 0, valueSum: 0 },
  ];
}

function withCounts(overrides: Partial<Record<LeadStatus, { count: number; valueSum?: number }>>): StatusBreakdownRow[] {
  return emptyBreakdown().map((row) => {
    const override = overrides[row.status];
    return override ? { ...row, count: override.count, valueSum: override.valueSum ?? row.valueSum } : row;
  });
}

describe("summarizeLeadKpis", () => {
  it("sums total leads across all 6 statuses", () => {
    const breakdown = withCounts({
      [LeadStatus.NEW]: { count: 3 },
      [LeadStatus.CONTACTED]: { count: 2 },
      [LeadStatus.INTERESTED]: { count: 1 },
      [LeadStatus.NEGOTIATION]: { count: 1 },
      [LeadStatus.WON]: { count: 4, valueSum: 40000 },
      [LeadStatus.LOST]: { count: 2 },
    });

    const kpis = summarizeLeadKpis(breakdown);

    expect(kpis.totalLeads).toBe(13); // 3+2+1+1+4+2
    expect(kpis.won).toBe(4);
    expect(kpis.lost).toBe(2);
    expect(kpis.inProgress).toBe(7); // NEW+CONTACTED+INTERESTED+NEGOTIATION = 3+2+1+1
    expect(kpis.totalWonSale).toBe(40000);
  });

  it("computes win rate as won / (won + lost), not won / total", () => {
    // 4 won, 1 lost, but 8 more in-progress leads that must NOT dilute the denominator.
    const breakdown = withCounts({
      [LeadStatus.NEW]: { count: 8 },
      [LeadStatus.WON]: { count: 4, valueSum: 1000 },
      [LeadStatus.LOST]: { count: 1 },
    });

    const kpis = summarizeLeadKpis(breakdown);

    expect(kpis.winRate).toBe(80); // round(4 / (4+1) * 100) = 80, NOT round(4/13*100)=31
  });

  it("win rate divide-by-zero guard: 0 won + 0 lost -> 0, not NaN", () => {
    const breakdown = withCounts({ [LeadStatus.NEW]: { count: 5 } });

    const kpis = summarizeLeadKpis(breakdown);

    expect(kpis.winRate).toBe(0);
    expect(Number.isFinite(kpis.winRate)).toBe(true);
  });

  it("an entirely-empty breakdown (no leads at all) yields all zeros, not NaN anywhere", () => {
    const kpis = summarizeLeadKpis(emptyBreakdown());

    expect(kpis).toEqual({
      totalLeads: 0,
      won: 0,
      lost: 0,
      inProgress: 0,
      totalWonSale: 0,
      winRate: 0,
    });
  });

  it("the sum of the status-breakdown counts always equals totalLeads (internal-consistency check)", () => {
    const breakdown = withCounts({
      [LeadStatus.NEW]: { count: 5 },
      [LeadStatus.CONTACTED]: { count: 3 },
      [LeadStatus.INTERESTED]: { count: 2 },
      [LeadStatus.NEGOTIATION]: { count: 1 },
      [LeadStatus.WON]: { count: 6, valueSum: 60000 },
      [LeadStatus.LOST]: { count: 4 },
    });

    const kpis = summarizeLeadKpis(breakdown);
    const sumOfCounts = breakdown.reduce((sum, row) => sum + row.count, 0);

    expect(sumOfCounts).toBe(kpis.totalLeads);
    expect(kpis.totalLeads).toBe(21);
  });
});

describe("buildLeadVolumePivot", () => {
  const SP_A = "sp-a";
  const SP_B = "sp-b";

  function row(period: string, salesPersonId: string | null, salesPersonName: string | null, count: number): LeadVolumeRow {
    return { period: new Date(`${period}T00:00:00.000Z`), salesPersonId, salesPersonName, count };
  }

  it("counts every lead exactly once: grand total equals the sum of all input counts", () => {
    const rows: LeadVolumeRow[] = [
      row("2026-08-01", SP_A, "Agent A", 3),
      row("2026-08-01", SP_B, "Agent B", 2),
      row("2026-08-02", SP_A, "Agent A", 1),
      row("2026-09-01", SP_B, "Agent B", 4),
    ];

    const pivot = buildLeadVolumePivot(rows, "day");

    expect(pivot.grandTotal).toBe(10); // 3+2+1+4
    const sumOfRowTotals = pivot.rows.reduce((sum, r) => sum + r.total, 0);
    const sumOfCellsPerColumn = pivot.columns.reduce(
      (sum, col) => sum + pivot.rows.reduce((s, r) => s + (r.countsBySpId[col.id] ?? 0), 0),
      0,
    );
    expect(sumOfRowTotals).toBe(10);
    expect(sumOfCellsPerColumn).toBe(10);
  });

  it("labels periods by granularity (day/month/year) via date_trunc-style truncation", () => {
    const rows: LeadVolumeRow[] = [row("2026-08-18", SP_A, "Agent A", 1)];

    expect(buildLeadVolumePivot(rows, "day").rows[0].key).toBe("2026-08-18");
    expect(buildLeadVolumePivot(rows, "month").rows[0].key).toBe("2026-08");
    expect(buildLeadVolumePivot(rows, "year").rows[0].key).toBe("2026");
  });

  it("groups a null salesPersonId under the Unassigned column, keyed separately from any real id", () => {
    const rows: LeadVolumeRow[] = [
      row("2026-08-01", null, null, 2),
      row("2026-08-01", SP_A, "Agent A", 1),
    ];

    const pivot = buildLeadVolumePivot(rows, "day");

    expect(pivot.columns).toHaveLength(2);
    expect(pivot.grandTotal).toBe(3);
    const unassignedCol = pivot.columns.find((c) => c.id !== SP_A);
    expect(unassignedCol).toBeDefined();
    expect(unassignedCol!.id).not.toBe(SP_A);
  });

  it("two different salespeople who happen to share a display name are kept in separate columns (keyed by id, not name)", () => {
    const rows: LeadVolumeRow[] = [
      row("2026-08-01", "sp-1", "Karim", 5),
      row("2026-08-01", "sp-2", "Karim", 7),
    ];

    const pivot = buildLeadVolumePivot(rows, "day");

    expect(pivot.columns).toHaveLength(2);
    expect(pivot.grandTotal).toBe(12);
  });

  it("sorts periods most-recent-first", () => {
    const rows: LeadVolumeRow[] = [
      row("2026-06-01", SP_A, "Agent A", 1),
      row("2026-08-01", SP_A, "Agent A", 1),
      row("2026-07-01", SP_A, "Agent A", 1),
    ];

    const pivot = buildLeadVolumePivot(rows, "month");

    expect(pivot.rows.map((r) => r.key)).toEqual(["2026-08", "2026-07", "2026-06"]);
  });
});

describe("getLeadVolumeRows — granularity guard", () => {
  it("rejects an invalid granularity before ever touching the database", async () => {
    const ctx = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });

    // "week" is not a valid VolumeGranularity — cast past the TS union to
    // simulate an unvalidated value arriving from a URL query param, the
    // one path this string can realistically be attacker/typo-controlled.
    await expect(getLeadVolumeRows(ctx, "week" as never, {})).rejects.toThrow(/invalid/i);
  });
});
