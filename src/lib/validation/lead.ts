import { z } from "zod";
import { ConnectionType, LeadSource, LeadStatus } from "@/generated/prisma/enums";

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
 * Zod schema for creating/updating a `Lead`. Mirrors the prototype's
 * `saveLead()` validation (`reference/inspire-broadband-crm.html`) but as a
 * real, server-enforced schema rather than a client-side `alert()`.
 *
 * Deliberately does **not** include `entryDate` or `calledOn`: `entryDate`
 * is system-assigned (today's date) on create and left alone on update —
 * it's not part of this task's create/edit form — and `calledOn` belongs to
 * the Follow-ups "call done" action built in Task 9.
 */
export const leadSchema = z
  .object({
    name: z.string().trim().min(1, "Customer name দিন"),
    phone: z.string().trim().regex(PHONE_REGEX, PHONE_ERROR_MESSAGE),
    area: optionalTrimmedString(),
    package: optionalTrimmedString(),
    source: z.enum(LeadSource, { error: "Lead source বাছাই করুন" }),
    boothLocation: optionalTrimmedString(),
    connectionType: z.enum(ConnectionType).default(ConnectionType.HOME),
    salesPersonId: optionalTrimmedString(),
    status: z.enum(LeadStatus).default(LeadStatus.NEW),
    followUpDate: optionalDate(),
    value: z.coerce
      .number("Value সংখ্যা হতে হবে")
      .int("Value পূর্ণ সংখ্যা হতে হবে")
      .nonnegative("Value ঋণাত্মক হতে পারবে না")
      .default(0),
    notes: optionalTrimmedString(),
  })
  .superRefine((data, ctx) => {
    if (data.source === LeadSource.SALES_BOOTH && !data.boothLocation) {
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
