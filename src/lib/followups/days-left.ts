import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";

/**
 * Days between `date` and `today` — negative when `date` is in the past
 * (overdue), `0` for today, positive for the future. Server-side analog of
 * the prototype's `daysLeft()` (`reference/inspire-broadband-crm.html`,
 * ~line 1117):
 *
 * ```js
 * function daysLeft(dateStr){
 *   const d = new Date(dateStr + 'T00:00:00');
 *   const today = new Date(todayStr() + 'T00:00:00');
 *   return Math.round((d - today) / 86400000);
 * }
 * ```
 *
 * The prototype parses both strings as *local* midnight in the browser;
 * this parses both as *UTC* midnight instead (`toDateInputValue`'s
 * existing UTC-slice convention for values read back from the DB — see
 * `src/lib/format.ts`). That's an equivalent calculation, not a
 * coincidence: `daysLeft` only ever differences two same-kind midnights
 * that are both offset from real UTC by the same fixed amount (Bangladesh,
 * this app's only locale, has no DST), so the offset cancels out of the
 * subtraction regardless of which fixed reference the two midnights share.
 *
 * `date` accepts the raw `Lead.followUpDate` value straight from Prisma (a
 * `Date` for the `@db.Date` column) or a caller-supplied `"YYYY-MM-DD"`
 * string (e.g. in tests). `today` defaults to the real "today" in the
 * browser's local calendar via `todayAsDateInputValue()` (matching the
 * prototype's `todayStr()`) but accepts an override for deterministic
 * tests.
 */
export function daysLeft(date: Date | string, today: string = todayAsDateInputValue()): number {
  const dateIso = typeof date === "string" ? date : toDateInputValue(date);
  const dateMs = Date.parse(`${dateIso}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  return Math.round((dateMs - todayMs) / 86400000);
}
