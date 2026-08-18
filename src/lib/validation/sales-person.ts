import { z } from "zod";

/**
 * `FormData.get(...)` yields `string | null`; a blank/never-filled optional
 * text input yields `""` or `null`. Both should behave like "not provided"
 * — same rationale/behavior as `lead.ts`'s helper of the same name (kept as
 * a private copy here rather than exported/shared, matching how `lead.ts`/
 * `customer.ts` each keep their own preprocessing helpers unexported).
 */
function emptyToUndefined(value: unknown): unknown {
  if (value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

function optionalTrimmedString() {
  return z.preprocess(emptyToUndefined, z.string().trim().optional());
}

/**
 * Zod schema for creating/updating a `SalesPerson` (the prototype's
 * `spModal`/`saveSp()`, `reference/inspire-broadband-crm.html`). Unlike
 * `Lead`/`Customer`, the prototype never validates `phone`'s format for a
 * Sales person — it's free text (`f-phone`'s value is just `.trim()`ed) —
 * so, deliberately, no `PHONE_REGEX` here.
 */
export const salesPersonSchema = z.object({
  name: z.string().trim().min(1, "Name দিন"),
  phone: optionalTrimmedString(),
});

/** The raw (pre-parse) shape the schema accepts — what a `<form>` posts. */
export type SalesPersonFormInput = z.input<typeof salesPersonSchema>;

/** The validated, defaulted, coerced shape ready to hand to Prisma. */
export type SalesPersonFormValues = z.output<typeof salesPersonSchema>;

/** `"YYYY-MM"` — matches `SalesTarget.month`'s stored format (`prisma/schema.prisma`). */
export const MONTH_REGEX = /^\d{4}-\d{2}$/;

export const MONTH_ERROR_MESSAGE = "মাস অবশ্যই YYYY-MM ফরম্যাটে হতে হবে (যেমন: 2026-08)";

/**
 * Zod schema for an `upsertSalesTarget(salesPersonId, month, targetAmount)`
 * payload — the `targetMonth`/`targetAmount` pair from the prototype's
 * `spModal` (`f-target-month`/`f-target`), validated as a real server-side
 * schema instead of the prototype's `Number(...) || 0` client-side coercion.
 */
export const salesTargetSchema = z.object({
  month: z.string().trim().regex(MONTH_REGEX, MONTH_ERROR_MESSAGE),
  targetAmount: z.coerce
    .number("Target সংখ্যা হতে হবে")
    .int("Target পূর্ণ সংখ্যা হতে হবে")
    .nonnegative("Target ঋণাত্মক হতে পারবে না")
    .default(0),
});

export type SalesTargetFormInput = z.input<typeof salesTargetSchema>;
export type SalesTargetFormValues = z.output<typeof salesTargetSchema>;
