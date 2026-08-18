/** `Tk 1,234` — matches the prototype's `money()` helper (~line 523 of `reference/inspire-broadband-crm.html`). */
export function formatMoney(value: number): string {
  return `Tk ${value.toLocaleString("en-US")}`;
}

/**
 * `YYYY-MM-DD`, or `—` for a missing date — matches the prototype's stored
 * date-string format (also what `<input type="date">` expects as a
 * `defaultValue`/`value`).
 */
export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const iso = typeof date === "string" ? date : date.toISOString();
  return iso.slice(0, 10);
}

/** Same as `formatDate` but returns `""` (not `—`) for a missing date, for use as an `<input type="date">` value. */
export function toDateInputValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const iso = typeof date === "string" ? date : date.toISOString();
  return iso.slice(0, 10);
}

/**
 * Today's date in the *local* calendar (`getFullYear`/`getMonth`/
 * `getDate`), as `YYYY-MM-DD` — for computing a "default this field to
 * today" value, as opposed to `toDateInputValue`, which formats an
 * already-known date/instant (e.g. a value already stored in the DB) via
 * UTC slicing.
 *
 * Those are different operations and must not be conflated: a Lead form's
 * "Added date" defaulting to `toDateInputValue(new Date())` looked
 * correct, but `toDateInputValue`'s `toISOString().slice(0, 10)` reads the
 * *UTC* calendar date of the instant, not the browser's local one. For a
 * Bangladesh user (UTC+6, this app's primary locale) filling out a new
 * lead between local midnight and 06:00 local time, UTC hasn't rolled over
 * yet — the form would silently pre-fill *yesterday's* date. This helper
 * reads the local calendar fields directly instead, so "today" always
 * means the browser's local today.
 */
export function todayAsDateInputValue(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
