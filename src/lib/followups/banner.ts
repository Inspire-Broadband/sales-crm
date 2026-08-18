import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";

export interface TodayBannerSplit<T> {
  /** Every row due exactly today (`daysLeft === 0`), regardless of call status. */
  dueToday: T[];
  /** Due today, `calledOn` is NOT today (or is null) — still needs a call. */
  pendingToday: T[];
  /** Due today, `calledOn` IS today — already called. */
  calledToday: T[];
}

/**
 * Was `calledOn` today? Exported (not just used internally by
 * `splitTodayBanner`) so `page.tsx` can compute the same per-row
 * "called today" state for the Call-done button's styling — which, per
 * the prototype's `isDoneToday` (~line 1452, used for the `call-btn.done`
 * class), is `l.calledOn === today` for a row REGARDLESS of that row's
 * `daysLeft`. Only the Time-left column's "✓ আজকে কল হয়েছে" tag override
 * additionally requires `daysLeft === 0` — that extra gate stays in
 * `page.tsx`, not here.
 */
export function isCalledOn(calledOn: Date | string | null, todayIso: string): boolean {
  if (!calledOn) return false;
  const calledIso = typeof calledOn === "string" ? calledOn : toDateInputValue(calledOn);
  return calledIso === todayIso;
}

/**
 * Splits the "due today" subset of the Follow-ups list into
 * pending-vs-already-called, for the today summary banner
 * (`src/app/(protected)/followups/page.tsx`). Server-side analog of the
 * prototype's `renderFollowUp()` (`reference/inspire-broadband-crm.html`,
 * ~line 1397):
 *
 * ```js
 * const dueToday = rows.filter(l => l.dl === 0);
 * const calledToday = dueToday.filter(l => l.calledOn === today);
 * const pendingToday = dueToday.filter(l => l.calledOn !== today);
 * ```
 *
 * **Not a filter on the main list** — `rows` here is the *full* set of
 * open follow-ups (every non-Won/non-Lost lead with a `followUpDate`,
 * already sorted by `daysLeft` ascending), and this function only carves
 * a same-day summary out of it for the banner. The page must still render
 * every row in `rows`, not just `dueToday`/`pendingToday` — see the doc
 * comment on `listScopedFollowUps` (`./queries.ts`).
 */
export function splitTodayBanner<T extends { daysLeft: number; calledOn: Date | string | null }>(
  rows: T[],
  todayIso: string = todayAsDateInputValue(),
): TodayBannerSplit<T> {
  const dueToday = rows.filter((row) => row.daysLeft === 0);
  const calledToday = dueToday.filter((row) => isCalledOn(row.calledOn, todayIso));
  const pendingToday = dueToday.filter((row) => !isCalledOn(row.calledOn, todayIso));
  return { dueToday, pendingToday, calledToday };
}
