"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { todayAsDateInputValue } from "@/lib/format";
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
 * Reschedule: updates `Lead.followUpDate` to a new date and appends a
 * `FollowUpEvent` row rather than overwriting history — mirrors the
 * prototype's `saveReschedule()` (`reference/inspire-broadband-crm.html`,
 * ~line 2705):
 *
 * ```js
 * l.followUpHistory.push({date:newDate, setOn:todayStr(), note});
 * l.followUp = newDate;
 * l.calledOn = todayStr();
 * ```
 *
 * Also sets `calledOn` to today, same as the prototype — rescheduling
 * implies the customer was actually reached (that's how the new date was
 * obtained), so it counts as today's call for the same-day banner too.
 *
 * Runs as a single transaction: the `Lead.followUpDate`/`calledOn` update
 * and the `FollowUpEvent` insert either both happen or neither does, and
 * the event is only created when the update actually matched a row in
 * `ctx`'s scope (mirrors `updateLead`'s won-conversion guard in
 * `leads/actions.ts`) — an out-of-scope/nonexistent id never gets a
 * dangling history row.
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
  });
  if (!parsed.success) {
    return {
      error: "ফর্মটি সঠিকভাবে পূরণ করুন।",
      fieldErrors: fieldErrorsOf(parsed.error),
      success: false,
    };
  }
  const { followUpDate, note } = parsed.data;
  const today = new Date(`${todayAsDateInputValue()}T00:00:00.000Z`);

  const result = await prisma.$transaction(async (tx) => {
    const updateResult = await tx.lead.updateMany({
      where: { id, ...getScopedWhere(ctx) },
      data: { followUpDate, calledOn: today },
    });

    if (updateResult.count > 0) {
      await tx.followUpEvent.create({
        data: { leadId: id, date: followUpDate, setOn: today, note: note ?? null },
      });
    }

    return updateResult;
  });

  if (result.count === 0) {
    return {
      error: "এই Lead খুঁজে পাওয়া যায়নি, অথবা এটি আপনার scope-এর বাইরে।",
      fieldErrors: {},
      success: false,
    };
  }

  revalidatePath("/followups");
  return { error: null, fieldErrors: {}, success: true };
}
