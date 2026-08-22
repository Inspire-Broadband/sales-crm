import { describe, expect, it } from "vitest";
import { isFollowUpHandled, splitTodayBanner } from "./banner";
import { todayAsDateInputValue } from "@/lib/format";

const TODAY = "2026-08-18";

interface Row {
  id: string;
  daysLeft: number;
  calledOn: Date | string | null;
}

describe("splitTodayBanner", () => {
  it("puts a due-today lead with calledOn === today in `calledToday`, not `pendingToday`", () => {
    const rows: Row[] = [{ id: "l1", daysLeft: 0, calledOn: TODAY }];
    const { calledToday, pendingToday } = splitTodayBanner(rows, TODAY);
    expect(calledToday.map((r) => r.id)).toEqual(["l1"]);
    expect(pendingToday).toEqual([]);
  });

  it("puts a due-today lead with calledOn on a DIFFERENT day in `pendingToday`", () => {
    const rows: Row[] = [{ id: "l2", daysLeft: 0, calledOn: "2026-08-17" }];
    const { calledToday, pendingToday } = splitTodayBanner(rows, TODAY);
    expect(pendingToday.map((r) => r.id)).toEqual(["l2"]);
    expect(calledToday).toEqual([]);
  });

  it("puts a due-today lead with calledOn === null in `pendingToday`", () => {
    const rows: Row[] = [{ id: "l3", daysLeft: 0, calledOn: null }];
    const { calledToday, pendingToday } = splitTodayBanner(rows, TODAY);
    expect(pendingToday.map((r) => r.id)).toEqual(["l3"]);
    expect(calledToday).toEqual([]);
  });

  it("accepts calledOn as a Date object (as returned by Prisma), not just a string", () => {
    const rows: Row[] = [{ id: "l4", daysLeft: 0, calledOn: new Date(`${TODAY}T00:00:00.000Z`) }];
    const { calledToday } = splitTodayBanner(rows, TODAY);
    expect(calledToday.map((r) => r.id)).toEqual(["l4"]);
  });

  it("excludes overdue and future rows from BOTH pendingToday and calledToday, but keeps them out of dueToday too", () => {
    const rows: Row[] = [
      { id: "overdue", daysLeft: -2, calledOn: null },
      { id: "future", daysLeft: 3, calledOn: null },
      { id: "today-pending", daysLeft: 0, calledOn: null },
    ];
    const { dueToday, pendingToday, calledToday } = splitTodayBanner(rows, TODAY);
    expect(dueToday.map((r) => r.id)).toEqual(["today-pending"]);
    expect(pendingToday.map((r) => r.id)).toEqual(["today-pending"]);
    expect(calledToday).toEqual([]);
  });

  it("a mixed batch of due-today leads splits correctly into pending vs. done, preserving each lead's original relative order", () => {
    const rows: Row[] = [
      { id: "a-pending", daysLeft: 0, calledOn: null },
      { id: "b-done", daysLeft: 0, calledOn: TODAY },
      { id: "c-pending", daysLeft: 0, calledOn: "2026-08-01" },
      { id: "d-done", daysLeft: 0, calledOn: TODAY },
    ];
    const { dueToday, pendingToday, calledToday } = splitTodayBanner(rows, TODAY);
    expect(dueToday.map((r) => r.id)).toEqual(["a-pending", "b-done", "c-pending", "d-done"]);
    expect(pendingToday.map((r) => r.id)).toEqual(["a-pending", "c-pending"]);
    expect(calledToday.map((r) => r.id)).toEqual(["b-done", "d-done"]);
  });

  it("defaults `todayIso` to the real current date when omitted", () => {
    const todayIso = todayAsDateInputValue();
    const rows: Row[] = [{ id: "l1", daysLeft: 0, calledOn: todayIso }];
    const { calledToday } = splitTodayBanner(rows);
    expect(calledToday.map((r) => r.id)).toEqual(["l1"]);
  });
});

describe("isFollowUpHandled", () => {
  it("is false when calledOn is null, regardless of daysLeft", () => {
    expect(isFollowUpHandled(null, 5)).toBe(false);
    expect(isFollowUpHandled(null, 0)).toBe(false);
    expect(isFollowUpHandled(null, -3)).toBe(false);
  });

  it("is true when calledOn is set and the follow-up date is still in the future", () => {
    expect(isFollowUpHandled(TODAY, 1)).toBe(true);
    expect(isFollowUpHandled(TODAY, 7)).toBe(true);
  });

  it("stops being true the moment the follow-up date is due today, even though calledOn is still set", () => {
    expect(isFollowUpHandled(TODAY, 0)).toBe(false);
  });

  it("is false once the follow-up date is overdue, even though calledOn is still set", () => {
    expect(isFollowUpHandled(TODAY, -1)).toBe(false);
  });

  it("accepts calledOn as a Date object, not just a string", () => {
    expect(isFollowUpHandled(new Date(`${TODAY}T00:00:00.000Z`), 2)).toBe(true);
  });
});
