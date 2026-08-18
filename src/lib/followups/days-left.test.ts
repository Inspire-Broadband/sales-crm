import { describe, expect, it } from "vitest";
import { daysLeft } from "./days-left";
import { todayAsDateInputValue } from "@/lib/format";

const TODAY = "2026-08-18";

describe("daysLeft", () => {
  it("is negative for a date in the past (overdue)", () => {
    expect(daysLeft("2026-08-15", TODAY)).toBe(-3);
  });

  it("is 0 for today", () => {
    expect(daysLeft("2026-08-18", TODAY)).toBe(0);
  });

  it("is positive for a date in the future", () => {
    expect(daysLeft("2026-08-25", TODAY)).toBe(7);
  });

  it("accepts a Date object (as returned by Prisma for a @db.Date column), not just a string", () => {
    expect(daysLeft(new Date("2026-08-20T00:00:00.000Z"), TODAY)).toBe(2);
    expect(daysLeft(new Date("2026-08-10T00:00:00.000Z"), TODAY)).toBe(-8);
  });

  it("defaults `today` to the real current date when omitted", () => {
    // Same call, computed with an explicit "today" equal to itself, must
    // always be 0 — a loose sanity check that the default path and the
    // explicit path agree without hard-coding "now" in the test.
    const todayIso = todayAsDateInputValue();
    expect(daysLeft(todayIso)).toBe(0);
  });

  it("sorts a mixed list ascending — most-overdue (most negative) first, today in the middle, future last", () => {
    const rows = [
      { name: "future-7", date: "2026-08-25" },
      { name: "overdue-3", date: "2026-08-15" },
      { name: "today", date: "2026-08-18" },
      { name: "overdue-10", date: "2026-08-08" },
      { name: "future-2", date: "2026-08-20" },
    ];

    const sorted = rows
      .map((row) => ({ ...row, dl: daysLeft(row.date, TODAY) }))
      .sort((a, b) => a.dl - b.dl);

    expect(sorted.map((row) => row.name)).toEqual([
      "overdue-10",
      "overdue-3",
      "today",
      "future-2",
      "future-7",
    ]);
    expect(sorted.map((row) => row.dl)).toEqual([-10, -3, 0, 2, 7]);
  });
});
