import { z } from "zod";
import { ConnectionType, LeadStatus } from "@/generated/prisma/enums";
import { SALES_BOOTH_SOURCE_NAME } from "@/lib/leads/constants";

/**
 * 11 digits total, must start with `0` — matches the prototype's phone rule
 * exactly (`reference/inspire-broadband-crm.html`'s `checkPhoneDuplicate`/
 * `saveLead`, e.g. `01712345678`).
 */
export const PHONE_REGEX = /^0\d{10}$/;

export const PHONE_ERROR_MESSAGE =
  "Phone নম্বর অবশ্যই 11 ডিজিটের হতে হবে এবং 0 দিয়ে শুরু হতে হবে (যেমন: 01712345678)";

/**
 * `FormData.get(...)` yields `string | null`; a blank/never-filled optional
 * text input yields `""` or `null`. Both should behave like "not provided"
 * rather than failing a `z.string()` type check or getting stored as an
 * empty string — so every optional field is preprocessed through this
 * before its real schema runs.
 */
function emptyToUndefined(value: unknown): unknown {
  if (value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

function optionalTrimmedString() {
  return z.preprocess(emptyToUndefined, z.string().trim().optional());
}

function optionalDate() {
  return z.preprocess(emptyToUndefined, z.coerce.date().optional());
}

/**
 * Like `optionalDate()`, but a missing/blank value resolves to *today*
 * instead of `undefined` — used only for `entryDate` ("Added date" in the
 * prototype's `leadModal`, `reference/inspire-broadband-crm.html:2288`),
 * which unlike `followUpDate` always needs some concrete value (the `Lead`
 * schema's `entryDate` column is non-nullable). A plain `z.coerce.date()
 * .default(...)` doesn't work here: Zod's `.default()` only substitutes
 * when the *raw* input is `undefined`, so a blank-but-present form value
 * (`""`) would reach `z.coerce.date()` directly and fail as an invalid
 * date instead of falling back — routing everything through this
 * preprocessor first avoids that.
 */
function dateDefaultingToToday() {
  return z.preprocess(
    (value) => (emptyToUndefined(value) === undefined ? new Date() : value),
    z.coerce.date(),
  );
}

/**
 * Zod schema for creating/updating a `Lead`. Mirrors the prototype's
 * `saveLead()` validation (`reference/inspire-broadband-crm.html`) but as a
 * real, server-enforced schema rather than a client-side `alert()`.
 *
 * `entryDate` ("Added date" in the prototype) is a real, editable field —
 * defaults to today when omitted (new leads), but a caller-supplied value
 * is honored so a lead entered a day or more late can be backdated to when
 * it actually came in, matching the prototype and keeping day/month-based
 * reporting (Task 8/11) accurate. `calledOn` is deliberately **not**
 * included: it belongs to the Follow-ups "call done" action built in
 * Task 9.
 */
export const leadSchema = z
  .object({
    name: z.string().trim().min(1, "Customer name দিন"),
    phone: z.string().trim().regex(PHONE_REGEX, PHONE_ERROR_MESSAGE),
    area: optionalTrimmedString(),
    package: optionalTrimmedString(),
    // Was a fixed LeadSource enum; now free text sourced from the
    // admin-editable LeadSource reference list (see
    // @/lib/leads/constants.ts's doc comment) — just required-non-empty
    // here, the same way area/package are validated, since "is this one of
    // the currently-configured options" is a UI-level (<select>) concern,
    // not something this schema enforces (matches how boothLocation/area
    // aren't checked against the Area/BoothLocation tables either).
    source: z.string().trim().min(1, "Lead source বাছাই করুন"),
    boothLocation: optionalTrimmedString(),
    connectionType: z.enum(ConnectionType).default(ConnectionType.HOME),
    salesPersonId: optionalTrimmedString(),
    status: z.enum(LeadStatus).default(LeadStatus.NEW),
    followUpDate: optionalDate(),
    entryDate: dateDefaultingToToday(),
    value: z.coerce
      .number("Value সংখ্যা হতে হবে")
      .int("Value পূর্ণ সংখ্যা হতে হবে")
      .nonnegative("Value ঋণাত্মক হতে পারবে না")
      .default(0),
    notes: optionalTrimmedString(),
  })
  .superRefine((data, ctx) => {
    if (data.source === SALES_BOOTH_SOURCE_NAME && !data.boothLocation) {
      ctx.addIssue({
        code: "custom",
        path: ["boothLocation"],
        message: "Sales Booth থেকে আসা Lead-এর জন্য Booth location আবশ্যক",
      });
    }
  });

/** The raw (pre-parse) shape the schema accepts — what a `<form>` posts. */
export type LeadFormInput = z.input<typeof leadSchema>;

/** The validated, defaulted, coerced shape ready to hand to Prisma. */
export type LeadFormValues = z.output<typeof leadSchema>;
