"use server";

import { Feature, LeadStatus } from "@/generated/prisma/enums";
import { convertLeadToCustomerIfWon } from "@/lib/customers/convert-lead-to-customer";
import { SALES_BOOTH_SOURCE_NAME } from "@/lib/leads/constants";
import { isUniquePhoneViolation } from "@/lib/leads/prisma-errors";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext, getScopedWhere } from "@/lib/scope";
import { leadSchema } from "@/lib/validation/lead";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { LeadFormState } from "./lead-form-state";

const DUPLICATE_PHONE_MESSAGE =
  "এই ফোন নম্বর দিয়ে আগেই একটা Lead আছে। একই নম্বরে দুইবার Lead যোগ করা যাবে না।";

const PERMISSION_ERROR_STATE: LeadFormState = {
  error: "এই কাজটি করার permission আপনার নেই।",
  fieldErrors: {},
};

function readLeadFormData(formData: FormData) {
  return {
    name: formData.get("name"),
    phone: formData.get("phone"),
    area: formData.get("area"),
    package: formData.get("package"),
    source: formData.get("source"),
    boothLocation: formData.get("boothLocation"),
    connectionType: formData.get("connectionType"),
    salesPersonId: formData.get("salesPersonId"),
    status: formData.get("status"),
    followUpDate: formData.get("followUpDate"),
    entryDate: formData.get("entryDate"),
    value: formData.get("value"),
    notes: formData.get("notes"),
  };
}

/** First field-level error per field name, keyed for `<input>`-adjacent display. */
function fieldErrorsOf(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

/**
 * Resolves the `salesPersonId` a Lead write should be saved with. A linked
 * Sales Agent's own id always wins over whatever the form posted — this is
 * the "data scoping is a hard requirement now" rule from Task 5 applied to
 * writes, not just reads: an agent must never be able to attribute a lead
 * to (or keep editing under) a different salesperson than themselves.
 * Unlinked users (Admin/Manager) use whatever the form selected.
 */
function resolveSalesPersonId(
  ctx: { linkedSalesPersonId: string | null },
  formValue: string | undefined,
) {
  return ctx.linkedSalesPersonId ?? formValue ?? null;
}

export async function createLead(
  _prevState: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.LEADS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR_STATE;
    throw error;
  }

  const parsed = leadSchema.safeParse(readLeadFormData(formData));
  if (!parsed.success) {
    return { error: "ফর্মটি সঠিকভাবে পূরণ করুন।", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;

  try {
    await prisma.lead.create({
      data: {
        name: data.name,
        phone: data.phone,
        area: data.area ?? null,
        package: data.package ?? null,
        source: data.source,
        boothLocation: data.source === SALES_BOOTH_SOURCE_NAME ? (data.boothLocation ?? null) : null,
        connectionType: data.connectionType,
        salesPersonId: resolveSalesPersonId(ctx, data.salesPersonId),
        status: data.status,
        followUpDate: data.followUpDate ?? null,
        value: data.value,
        notes: data.notes ?? null,
        // Honors a caller-supplied "Added date" (backdating a late entry);
        // defaults to today when omitted — see dateDefaultingToToday() in
        // lib/validation/lead.ts.
        entryDate: data.entryDate,
      },
    });
  } catch (error) {
    if (isUniquePhoneViolation(error)) {
      return { error: DUPLICATE_PHONE_MESSAGE, fieldErrors: { phone: DUPLICATE_PHONE_MESSAGE } };
    }
    throw error;
  }

  revalidatePath("/leads");
  redirect("/leads");
}

/**
 * Bind the lead id first (`updateLead.bind(null, id)`) so the resulting
 * function matches `useActionState`'s `(prevState, formData)` signature.
 *
 * Status is just another field here, but a status change that results in
 * `WON` also triggers the Task 7 Won→Customer auto-conversion
 * (`convertLeadToCustomerIfWon`, `@/lib/customers/convert-lead-to-customer`)
 * — run inside the same `prisma.$transaction` as the lead update itself, so
 * the conversion's check-then-create can't observe a lead update that later
 * rolls back, and so its own race-closing behavior (see that function's
 * doc comment) applies atomically alongside the update. A save that leaves
 * the lead's status as `WON` redirects to `/customers` instead of `/leads`
 * on success, so the agent lands on the record the conversion (or an
 * earlier one) produced.
 */
export async function updateLead(
  id: string,
  _prevState: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.LEADS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR_STATE;
    throw error;
  }

  const parsed = leadSchema.safeParse(readLeadFormData(formData));
  if (!parsed.success) {
    return { error: "ফর্মটি সঠিকভাবে পূরণ করুন।", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;
  const salesPersonId = resolveSalesPersonId(ctx, data.salesPersonId);

  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.lead.updateMany({
        // Scoped: a linked Sales Agent's updateMany only ever matches rows
        // that are already theirs, so attempting to edit another agent's
        // lead (e.g. by guessing/crafting an id) silently matches zero rows
        // instead of mutating someone else's data.
        where: { id, ...getScopedWhere(ctx) },
        data: {
          name: data.name,
          phone: data.phone,
          area: data.area ?? null,
          package: data.package ?? null,
          source: data.source,
          boothLocation:
            data.source === SALES_BOOTH_SOURCE_NAME ? (data.boothLocation ?? null) : null,
          connectionType: data.connectionType,
          salesPersonId,
          status: data.status,
          followUpDate: data.followUpDate ?? null,
          entryDate: data.entryDate,
          value: data.value,
          notes: data.notes ?? null,
        },
      });

      // Only convert when the update actually matched a row in ctx's scope
      // — an out-of-scope/nonexistent id (updateResult.count === 0) should
      // never create a Customer.
      //
      // Deliberately NOT gated behind a separate `requirePermission(ctx,
      // Feature.CUSTOMERS, "write")` check (Task 10): this is a
      // system-triggered side effect of the LEADS "write" the caller
      // already passed above, not a direct user action against the
      // Customers feature — mirrors the prototype, which has no separate
      // permission gate on its Won→Customer auto-conversion either.
      if (updateResult.count > 0) {
        await convertLeadToCustomerIfWon(tx, {
          id,
          name: data.name,
          phone: data.phone,
          area: data.area ?? null,
          package: data.package ?? null,
          connectionType: data.connectionType,
          salesPersonId,
          status: data.status,
        });
      }

      return updateResult;
    });
  } catch (error) {
    if (isUniquePhoneViolation(error)) {
      return { error: DUPLICATE_PHONE_MESSAGE, fieldErrors: { phone: DUPLICATE_PHONE_MESSAGE } };
    }
    throw error;
  }

  if (result.count === 0) {
    return {
      error: "এই Lead খুঁজে পাওয়া যায়নি, অথবা এটি আপনার scope-এর বাইরে।",
      fieldErrors: {},
    };
  }

  revalidatePath("/leads");
  if (data.status === LeadStatus.WON) {
    // A Won save always has a corresponding Customer by this point (either
    // just created by convertLeadToCustomerIfWon above, or already existed
    // from a prior save) — land the agent there instead of back on the
    // Leads list, per product request.
    revalidatePath("/customers");
    redirect("/customers");
  }
  redirect("/leads");
}

/** Bind the lead id (`deleteLead.bind(null, id)`) for use as a `<form action>`. */
export async function deleteLead(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.LEADS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/leads");
    throw error;
  }

  // Scoped the same way as updateLead: deleteMany only ever matches a row
  // that's already in ctx's scope, so this is a silent no-op (not an
  // error/leak) for an id outside it.
  await prisma.lead.deleteMany({ where: { id, ...getScopedWhere(ctx) } });

  revalidatePath("/leads");
  redirect("/leads");
}
