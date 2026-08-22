import { z } from "zod";
import { CALL_OUTCOME_STATUSES } from "@/lib/followups/resolve-call-status";

/**
 * `FormData.get(...)` yields `string | null`; a blank input yields `""` or
 * `null` — both should behave like "not provided" rather than reaching
 * `z.coerce.date()` as an unparseable empty string. Same helper as
 * `lib/validation/lead.ts`'s copy (kept private/unshared per that file's
 * own convention of not exporting it).
 */
function emptyToUndefined(value: unknown): unknown {
  if (value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

/**
 * Zod schema for the Follow-ups "Call" modal
 * (`src/app/(protected)/followups/call-button.tsx`) — the server-enforced
 * counterpart of the prototype's `saveReschedule()`
 * (`reference/inspire-broadband-crm.html`, ~line 2705), which just
 * `alert()`s if `f-newfollowup` is blank.
 *
 * `status` lets an agent optionally record the outcome of the call — only
 * `CALL_OUTCOME_STATUSES` (Interested/Negotiation/Won/Lost) are valid; New
 * and Contacted are excluded on purpose (system-managed, see
 * `resolveCallStatus`), so the `<select>` offers a blank "no change" option
 * too, which arrives here as an empty string and is treated as "not
 * provided" — same as `note`, `resolveCallStatus` decides the actual status
 * from there.
 */
export const rescheduleFollowUpSchema = z.object({
  followUpDate: z.preprocess(emptyToUndefined, z.coerce.date("নতুন follow-up date দিন")),
  note: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(CALL_OUTCOME_STATUSES, { error: "সঠিক Status বাছাই করুন" }).optional(),
  ),
});

export type RescheduleFollowUpInput = z.input<typeof rescheduleFollowUpSchema>;
export type RescheduleFollowUpValues = z.output<typeof rescheduleFollowUpSchema>;
