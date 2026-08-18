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
