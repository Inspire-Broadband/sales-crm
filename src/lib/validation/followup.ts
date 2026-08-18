import { z } from "zod";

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
 * Zod schema for the Follow-ups "Reschedule" modal
 * (`src/app/(protected)/followups/reschedule-dialog.tsx`) — the
 * server-enforced counterpart of the prototype's `saveReschedule()`
 * (`reference/inspire-broadband-crm.html`, ~line 2705), which just
 * `alert()`s if `f-newfollowup` is blank.
 */
export const rescheduleFollowUpSchema = z.object({
  followUpDate: z.preprocess(emptyToUndefined, z.coerce.date("নতুন follow-up date দিন")),
  note: z.preprocess(emptyToUndefined, z.string().trim().optional()),
});

export type RescheduleFollowUpInput = z.input<typeof rescheduleFollowUpSchema>;
export type RescheduleFollowUpValues = z.output<typeof rescheduleFollowUpSchema>;
