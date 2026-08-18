import { z } from "zod";
import { ConnectionStatus, ConnectionType } from "@/generated/prisma/enums";
import { PHONE_ERROR_MESSAGE, PHONE_REGEX } from "./lead";

/**
 * `FormData.get(...)` yields `string | null`; a blank/never-filled optional
 * text input yields `""` or `null`. Both should behave like "not provided"
 * — same rationale/behavior as `lead.ts`'s helper of the same name (kept as
 * a private copy here rather than exported/shared, matching how `lead.ts`
 * keeps its own preprocessing helpers unexported).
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
 * Like `lead.ts`'s `dateDefaultingToToday()`: a missing/blank value
 * resolves to *today* rather than `undefined` — used for `joinDate`, which
 * (like Lead's `entryDate`) is a non-nullable `@db.Date` column that always
 * needs a concrete value, whether the customer was just auto-converted from
 * a Won lead or added manually through this form.
 */
function dateDefaultingToToday() {
  return z.preprocess(
    (value) => (emptyToUndefined(value) === undefined ? new Date() : value),
    z.coerce.date(),
  );
}

/**
 * Zod schema for creating/updating a `Customer` through the manual
 * Customer form (`reference/inspire-broadband-crm.html`'s `customerModal`/
 * `saveCustomer()`). The Won→Customer auto-conversion path (Task 7's other
 * half, `src/lib/customers/convert-lead-to-customer.ts`) does **not** go
 * through this schema — it builds its own well-typed `Customer` create data
 * directly from an already-validated `Lead`, so `sourceLeadId` is
 * deliberately not a field here: it's a system-managed link, never
 * user-editable through this form.
 */
export const customerSchema = z.object({
  name: z.string().trim().min(1, "Customer name দিন"),
  phone: z.string().trim().regex(PHONE_REGEX, PHONE_ERROR_MESSAGE),
  area: optionalTrimmedString(),
  package: optionalTrimmedString(),
  connectionType: z.enum(ConnectionType).default(ConnectionType.HOME),
  bill: z.coerce
    .number("Monthly bill সংখ্যা হতে হবে")
    .int("Monthly bill পূর্ণ সংখ্যা হতে হবে")
    .nonnegative("Monthly bill ঋণাত্মক হতে পারবে না")
    .default(0),
  salesPersonId: optionalTrimmedString(),
  joinDate: dateDefaultingToToday(),
  connStatus: z.enum(ConnectionStatus).default(ConnectionStatus.ACTIVE),
  notes: optionalTrimmedString(),
});

/** The raw (pre-parse) shape the schema accepts — what a `<form>` posts. */
export type CustomerFormInput = z.input<typeof customerSchema>;

/** The validated, defaulted, coerced shape ready to hand to Prisma. */
export type CustomerFormValues = z.output<typeof customerSchema>;
