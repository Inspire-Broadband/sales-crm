import { afterEach, describe, expect, it } from "vitest";
import { todayAsDateInputValue, toDateInputValue } from "./format";

/**
 * Regression coverage for a bug caught during Task 6 code review: the Lead
 * form's "Added date" default was computed via
 * `toDateInputValue(new Date())`, which formats via
 * `date.toISOString().slice(0, 10)` — the instant's *UTC* calendar date,
 * not the browser's *local* calendar date. For a Bangladesh user (UTC+6,
 * this app's primary locale), a lead started between local midnight and
 * 06:00 local time would silently pre-fill "yesterday" instead of "today",
 * because UTC hasn't rolled over to the new day yet.
 *
 * `process.env.TZ` is set here (and restored in `afterEach`) to
 * deterministically reproduce that UTC/local mismatch — Node reads `TZ`
 * live on every `Date` local-time getter call, not just at process start,
 * so this reliably exercises both sides of the bug without needing to run
 * on an actual UTC+6 machine.
 */
describe("todayAsDateInputValue", () => {
  const originalTz = process.env.TZ;

  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it("uses the LOCAL calendar date, not the UTC calendar date, for a positive UTC offset (Asia/Dhaka, UTC+6) near local midnight", () => {
    process.env.TZ = "Asia/Dhaka";
    // 2026-08-17T19:30:00Z is 2026-08-18 01:30 in Dhaka (UTC+6) — already
    // the next local day, even though UTC is still on the 17th.
    const instant = new Date("2026-08-17T19:30:00.000Z");

    expect(todayAsDateInputValue(instant)).toBe("2026-08-18");
    // Prove this genuinely differs from the UTC-slicing approach — i.e.
    // that this test would have caught the original bug.
    expect(toDateInputValue(instant)).toBe("2026-08-17");
  });

  it("uses the LOCAL calendar date for a negative UTC offset (America/Los_Angeles, UTC-8) in the local evening", () => {
    process.env.TZ = "America/Los_Angeles";
    // 2026-01-15T07:30:00Z is 2026-01-14 23:30 in Los Angeles (UTC-8) —
    // still the previous local day, even though UTC has already rolled
    // over to the 15th.
    const instant = new Date("2026-01-15T07:30:00.000Z");

    expect(todayAsDateInputValue(instant)).toBe("2026-01-14");
    expect(toDateInputValue(instant)).toBe("2026-01-15");
  });

  it("pads single-digit month/day with a leading zero", () => {
    process.env.TZ = "UTC";
    expect(todayAsDateInputValue(new Date("2026-03-05T12:00:00.000Z"))).toBe("2026-03-05");
  });

  it("defaults to the current instant when called with no argument", () => {
    process.env.TZ = "UTC";
    const before = new Date();
    const result = todayAsDateInputValue();
    const after = new Date();
    // Loosely bound: the result should equal "today" as of just before or
    // just after the call (guards against a hardcoded/stale value without
    // being flaky around a real midnight rollover in CI).
    expect([todayAsDateInputValue(before), todayAsDateInputValue(after)]).toContain(result);
  });
});

describe('toDateInputValue (unchanged — formats an already-known instant/value, not "now")', () => {
  it("still formats via UTC slicing, as it did before this fix", () => {
    expect(toDateInputValue(new Date("2026-08-17T19:30:00.000Z"))).toBe("2026-08-17");
  });

  it("still returns an empty string for a missing date", () => {
    expect(toDateInputValue(null)).toBe("");
    expect(toDateInputValue(undefined)).toBe("");
  });
});
