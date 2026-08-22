"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Feature, LeadStatus } from "@/generated/prisma/enums";
import { convertLeadToCustomerIfWon } from "@/lib/customers/convert-lead-to-customer";
import { prisma } from "@/lib/prisma";
import { todayAsDateInputValue } from "@/lib/format";
import { resolveCallStatus } from "@/lib/followups/resolve-call-status";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { getCurrentUserContext, getScopedWhere } from "@/lib/scope";
import { rescheduleFollowUpSchema } from "@/lib/validation/followup";
import type { RescheduleFormState } from "./followup-form-state";

/** First field-level error per field name — same helper shape as `leads/actions.ts`/`team/actions.ts`. */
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
 * Reschedule (a.k.a. the Follow-ups "Call" modal): updates
 * `Lead.followUpDate` and `Lead.status`, and appends a `FollowUpEvent` row
 * rather than overwriting history — mirrors the prototype's
 * `saveReschedule()` (`reference/inspire-broadband-crm.html`, ~line 2705):
 *
 * ```js
 * l.followUpHistory.push({date:newDate, setOn:todayStr(), note});
 * l.followUp = newDate;
 * l.calledOn = todayStr();
 * ```
 *
 * Also sets `calledOn` to today, same as the prototype — confirming a call
 * implies the customer was actually reached (that's how the new date/status
 * was obtained), so it counts as today's call for the same-day banner too.
 *
 * `status` lets the agent optionally record the outcome of the call — see
 * `resolveCallStatus` (`@/lib/followups/resolve-call-status`) for exactly
 * how an explicit choice vs. leaving it blank resolves to the Lead's actual
 * new status, including the "NEW becomes CONTACTED on first contact"
 * system-managed default. If the resolved status comes out as `WON`, this
 * triggers the same `convertLeadToCustomerIfWon` auto-conversion
 * `updateLead` (`leads/actions.ts`) uses — there must only be one path to
 * "Won creates a Customer", not one per place status can be changed — and
 * redirects to `/customers` afterward, for the same reason and matching the
 * same "land on the record you just produced" behavior `updateLead` has.
 *
 * Runs as a single transaction: reads the lead's current status/fields
 * first (needed both to resolve the new status and, if it resolves to WON,
 * for the conversion — neither is derivable from this form's own inputs),
 * then the `Lead` update and the `FollowUpEvent` insert either both happen
 * or neither does. Nothing is attempted for an out-of-scope/nonexistent id.
 */
export async function rescheduleFollowUp(
  id: string,
  _prevState: RescheduleFormState,
  formData: FormData,
): Promise<RescheduleFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.FOLLOWUP, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return {
        error: "এই কাজটি করার permission আপনার নেই।",
        fieldErrors: {},
        success: false,
      };
    }
    throw error;
  }

  const parsed = rescheduleFollowUpSchema.safeParse({
    followUpDate: formData.get("followUpDate"),
    note: formData.get("note"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    return {
      error: "ফর্মটি সঠিকভাবে পূরণ করুন।",
      fieldErrors: fieldErrorsOf(parsed.error),
      success: false,
    };
  }
  const { followUpDate, note, status: explicitStatus } = parsed.data;
  const today = new Date(`${todayAsDateInputValue()}T00:00:00.000Z`);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.lead.findFirst({
      where: { id, ...getScopedWhere(ctx) },
      select: {
        name: true,
        phone: true,
        area: true,
        package: true,
        connectionType: true,
        salesPersonId: true,
        status: true,
      },
    });
    if (!existing) return { found: false as const };

    const status = resolveCallStatus(existing.status, explicitStatus);

    await tx.lead.updateMany({
      where: { id, ...getScopedWhere(ctx) },
      data: { followUpDate, calledOn: today, status },
    });

    await tx.followUpEvent.create({
      data: { leadId: id, date: followUpDate, setOn: today, note: note ?? null },
    });

    await convertLeadToCustomerIfWon(tx, { id, ...existing, status }, today);

    return { found: true as const, status };
  });

  if (!result.found) {
    return {
      error: "এই Lead খুঁজে পাওয়া যায়নি, অথবা এটি আপনার scope-এর বাইরে।",
      fieldErrors: {},
      success: false,
    };
  }

  revalidatePath("/followups");
  if (result.status === LeadStatus.WON) {
    revalidatePath("/customers");
    redirect("/customers");
  }
  return { error: null, fieldErrors: {}, success: true };
}
