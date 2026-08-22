import { LeadStatus } from "@/generated/prisma/enums";

/**
 * The Lead statuses an agent can explicitly pick as the outcome of a call,
 * in the Follow-ups Call form (`src/app/(protected)/followups/call-button.tsx`).
 *
 * `NEW` and `CONTACTED` are deliberately excluded — per product decision,
 * those two are system-managed, not agent-picked: `NEW` is only ever the
 * status a Lead is created with, and `CONTACTED` is set automatically the
 * first time a call is confirmed (see `resolveCallStatus` below). The
 * agent's job in this form is to record a real outcome of the
 * conversation — Interested/Negotiation/Won/Lost — not bookkeeping.
 */
export const CALL_OUTCOME_STATUSES = [
  LeadStatus.INTERESTED,
  LeadStatus.NEGOTIATION,
  LeadStatus.WON,
  LeadStatus.LOST,
] as const;

export type CallOutcomeStatus = (typeof CALL_OUTCOME_STATUSES)[number];

/**
 * Narrows a Lead's current status to a `CallOutcomeStatus`, for the Call
 * form's `<select>` to decide whether it can default to the lead's real
 * current value (Interested/Negotiation/Won/Lost) or must fall back to the
 * "no change" placeholder option (New/Contacted — not selectable there).
 */
export function isCallOutcomeStatus(status: LeadStatus): status is CallOutcomeStatus {
  return (CALL_OUTCOME_STATUSES as readonly LeadStatus[]).includes(status);
}

/**
 * Resolves the Lead status a confirmed call should result in.
 *
 * - An explicit outcome (`explicitStatus` set, one of `CALL_OUTCOME_STATUSES`)
 *   always wins — the agent's judgment about how the call actually went
 *   overrides any automatic default, regardless of what the lead's status
 *   was before the call.
 * - Otherwise (the agent left the outcome unselected — "no change"): a lead
 *   that was still `NEW` automatically becomes `CONTACTED` — the mere act
 *   of successfully reaching someone is itself a status change, per product
 *   decision ("once a lead has been called, change the initial status to
 *   contacted"). Any other current status (already `CONTACTED` or further
 *   along the pipeline) is left exactly as it was.
 */
export function resolveCallStatus(
  currentStatus: LeadStatus,
  explicitStatus: CallOutcomeStatus | undefined,
): LeadStatus {
  if (explicitStatus) return explicitStatus;
  return currentStatus === LeadStatus.NEW ? LeadStatus.CONTACTED : currentStatus;
}
