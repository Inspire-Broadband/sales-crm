import { LeadStatus } from "@/generated/prisma/enums";

/**
 * The subset of a Prisma client (or `prisma.$transaction`'s `tx`) this
 * module needs, so tests can pass an in-memory stub instead of a real
 * database connection — same dependency-injection pattern as
 * `ConvertLeadToCustomerDb` (`src/lib/customers/convert-lead-to-customer.ts`).
 * A real Prisma client's `lead.findMany`/`salesTarget.findUnique`/
 * `salesTarget.findMany` satisfy this structurally, so no adapting is
 * needed at real call sites (Task 8's Team page, Task 11's Reporting page).
 */
export interface AchievementDb {
  lead: {
    findMany: (args: {
      where: {
        salesPersonId: string;
        entryDate: { gte: Date; lt?: Date; lte?: Date };
      };
      select: { status: true; value: true };
    }) => Promise<{ status: LeadStatus; value: number }[]>;
  };
  salesTarget: {
    findUnique: (args: {
      where: { salesPersonId_month: { salesPersonId: string; month: string } };
      select: { targetAmount: true };
    }) => Promise<{ targetAmount: number } | null>;
    findMany: (args: {
      where: { salesPersonId: string; month: { in: string[] } };
      select: { month: true; targetAmount: true };
    }) => Promise<{ month: string; targetAmount: number }[]>;
  };
}

/** Shared shape returned by both `computeSpMetrics` and `computeSpMetricsRange`. */
export interface SpMetrics {
  totalLeads: number;
  won: number;
  lost: number;
  /** Sum of `value` over this salesperson's Won leads in the period. */
  achieved: number;
  /** Sum of `SalesTarget.targetAmount` across every month the period spans (0 if none set). */
  target: number;
  /** `target > 0 ? Math.min(100, Math.round(achieved/target*100)) : 0` — never NaN/Infinity. */
  achievementPct: number;
}

export interface SpMetricsForMonth extends SpMetrics {
  month: string;
}

export interface SpMetricsForRange extends SpMetrics {
  from: Date;
  to: Date;
}

/**
 * `achievementPct = target > 0 ? Math.min(100, Math.round(achieved/target*100)) : 0`
 * — ports the prototype's `computeSpMetrics`/`computeSpMetricsRange`'s `pct`
 * line (`reference/inspire-broadband-crm.html`) exactly, including the
 * divide-by-zero guard: a salesperson with no target set for the period
 * gets `0%`, never `NaN`/`Infinity`, regardless of how much they achieved.
 */
function computeAchievementPct(achieved: number, target: number): number {
  return target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0;
}

/** Single pass over a period's leads: total/won/lost counts + achieved (sum of Won `value`). */
function summarizeLeads(leads: { status: LeadStatus; value: number }[]): {
  totalLeads: number;
  won: number;
  lost: number;
  achieved: number;
} {
  let won = 0;
  let lost = 0;
  let achieved = 0;
  for (const lead of leads) {
    if (lead.status === LeadStatus.WON) {
      won += 1;
      achieved += lead.value;
    } else if (lead.status === LeadStatus.LOST) {
      lost += 1;
    }
  }
  return { totalLeads: leads.length, won, lost, achieved };
}

/** `[start, end)` half-open UTC range covering every `entryDate` stamped as being in `month` ("YYYY-MM"). */
function monthDateRangeUTC(month: string): { start: Date; end: Date } {
  const [year, monthNum] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNum - 1, 1));
  const end = new Date(Date.UTC(year, monthNum, 1));
  return { start, end };
}

/** `"YYYY-MM"` for a `Date`, read via UTC fields — matches `entryDate`'s `@db.Date` (no time-of-day) storage. */
function monthKeyUTC(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Every `"YYYY-MM"` month key from `from`'s month through `to`'s month,
 * inclusive — direct port of the prototype's `monthsBetween()`
 * (`reference/inspire-broadband-crm.html`). A range entirely within one
 * calendar month yields a single-element array; a range spanning a year
 * boundary (e.g. Nov 2026 → Feb 2027) correctly rolls `month` past 12 back
 * to 1 while incrementing `year`. `guard` is the same safety valve the
 * prototype uses (240 iterations — 20 years) against a malformed/reversed
 * `from`/`to` pair looping forever; it silently truncates rather than
 * throwing, matching the prototype's behavior.
 */
export function monthsBetween(from: Date, to: Date): string[] {
  const months: string[] = [];
  let year = from.getUTCFullYear();
  let month = from.getUTCMonth() + 1; // 1-12
  const endYear = to.getUTCFullYear();
  const endMonth = to.getUTCMonth() + 1;

  let guard = 0;
  while ((year < endYear || (year === endYear && month <= endMonth)) && guard < 240) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    guard += 1;
  }
  return months;
}

/**
 * Sum of `SalesTarget.targetAmount` across every month `[from, to]` spans —
 * port of the prototype's `getTargetForRange()`. A month with no
 * `SalesTarget` row at all contributes `0`, not an error — same as the
 * prototype's `(sp.targets && sp.targets[mk]) || 0`.
 */
export async function getTargetForRange(
  db: AchievementDb,
  salesPersonId: string,
  from: Date,
  to: Date,
): Promise<number> {
  const months = monthsBetween(from, to);
  if (months.length === 0) return 0;

  const rows = await db.salesTarget.findMany({
    where: { salesPersonId, month: { in: months } },
    select: { month: true, targetAmount: true },
  });
  const targetByMonth = new Map(rows.map((row) => [row.month, row.targetAmount]));

  return months.reduce((sum, month) => sum + (targetByMonth.get(month) ?? 0), 0);
}

/**
 * Port of the prototype's `computeSpMetrics(sp, monthKey)`: for
 * `salesPersonId`'s Leads with `entryDate` in `month` ("YYYY-MM") — total
 * count, Won count, Lost count, and `achieved` (sum of `value` over the Won
 * ones). `target` is that single month's `SalesTarget.targetAmount` (`0` if
 * none set).
 */
export async function computeSpMetrics(
  db: AchievementDb,
  salesPersonId: string,
  month: string,
): Promise<SpMetricsForMonth> {
  const { start, end } = monthDateRangeUTC(month);

  const [leads, targetRow] = await Promise.all([
    db.lead.findMany({
      where: { salesPersonId, entryDate: { gte: start, lt: end } },
      select: { status: true, value: true },
    }),
    db.salesTarget.findUnique({
      where: { salesPersonId_month: { salesPersonId, month } },
      select: { targetAmount: true },
    }),
  ]);

  const summary = summarizeLeads(leads);
  const target = targetRow?.targetAmount ?? 0;

  return {
    ...summary,
    target,
    achievementPct: computeAchievementPct(summary.achieved, target),
    month,
  };
}

/**
 * Port of the prototype's `computeSpMetricsRange(sp, from, to)`: same
 * total/won/lost/achieved as `computeSpMetrics`, but over an arbitrary
 * `[from, to]` date range (inclusive of both ends, matching the prototype's
 * string comparison `entryDate >= from && entryDate <= to`) instead of a
 * single calendar month. `target` is the sum of `SalesTarget.targetAmount`
 * across every month the range spans (`getTargetForRange`, above) — a range
 * within a single month sums just that one month; a range spanning several
 * months (including ones with no target row set, contributing `0`) sums
 * across all of them.
 */
export async function computeSpMetricsRange(
  db: AchievementDb,
  salesPersonId: string,
  from: Date,
  to: Date,
): Promise<SpMetricsForRange> {
  const [leads, target] = await Promise.all([
    db.lead.findMany({
      where: { salesPersonId, entryDate: { gte: from, lte: to } },
      select: { status: true, value: true },
    }),
    getTargetForRange(db, salesPersonId, from, to),
  ]);

  const summary = summarizeLeads(leads);

  return {
    ...summary,
    target,
    achievementPct: computeAchievementPct(summary.achieved, target),
    from,
    to,
  };
}

// Exported for tests / potential reuse by Task 11 (e.g. labeling a range by
// the months it spans).
export { monthKeyUTC };
