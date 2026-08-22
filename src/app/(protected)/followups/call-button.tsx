"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { LeadStatus } from "@/generated/prisma/enums";
import { Button, buttonClasses } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { CallIcon, CheckIcon } from "@/components/ui/icons";
import { Callout } from "@/components/ui/layout";
import { Modal, ModalCancelButton } from "@/components/ui/modal";
import { cn } from "@/components/ui/cn";
import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";
import { LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { CALL_OUTCOME_STATUSES, isCallOutcomeStatus } from "@/lib/followups/resolve-call-status";
import { rescheduleFollowUp } from "./actions";
import { INITIAL_RESCHEDULE_FORM_STATE } from "./followup-form-state";

interface HistoryEntry {
  date: Date;
  setOn: Date;
  note: string | null;
}

interface CallButtonProps {
  leadId: string;
  leadName: string;
  phone: string;
  currentFollowUpDate: Date;
  currentStatus: LeadStatus;
  history: HistoryEntry[];
  /**
   * Green/"already handled" state — `isFollowUpHandled(row.calledOn,
   * row.daysLeft)` (`@/lib/followups/banner`), computed by the caller from
   * data this component doesn't otherwise need. True from the moment a
   * call is confirmed (the Reschedule form below is submitted) until the
   * new follow-up date is actually due.
   */
  handled: boolean;
}

/**
 * The single Follow-ups row action: previously two separate controls (a
 * "Call done" toggle and a "Reschedule" button) merged into one, per
 * product request — there is no standalone way to mark a call done anymore.
 * Submitting the Reschedule form below IS what confirms the call happened
 * (it sets `Lead.calledOn` as a side effect, see `rescheduleFollowUp` in
 * `./actions.ts`); closing the dialog without submitting records nothing,
 * exactly as if the call never happened.
 *
 * Clicking the button does two things at once, in a single click:
 *   1. Navigates the `tel:` href, which the browser/OS intercepts as a
 *      request to open the phone dialer (on mobile) or an "open with…"
 *      prompt (on desktop) — it does not actually leave this page, so the
 *      React tree stays mounted.
 *   2. Opens the reschedule dialog via `onClick`, same click.
 * A web app has no reliable way to detect when a phone call actually ends,
 * so there is no "dial, wait, then show the form" sequencing — both start
 * together, and the form simply sits open, ready for whenever the agent
 * gets back to it.
 *
 * Rendered as a real `<a href="tel:…">` (not the `Button` component, which
 * only renders a `<button>`) so it's a genuine tel: link — reachable via
 * keyboard/screen reader as a link, not just a click target — using the
 * same `buttonClasses()` the `Button`/`ButtonLink` components share.
 */
export function CallButton({
  leadId,
  leadName,
  phone,
  currentFollowUpDate,
  currentStatus,
  history,
  handled,
}: CallButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLAnchorElement>(null);

  return (
    <>
      <a
        ref={triggerRef}
        href={`tel:${phone}`}
        onClick={() => setOpen(true)}
        className={cn(
          buttonClasses("secondary", "sm"),
          handled && "border-green bg-green-tint text-ink hover:bg-green-tint",
        )}
        title={
          handled
            ? "এই follow-up-এর জন্য কল করা হয়ে গেছে — পরের তারিখের আগে আবার কল করতে চাইলে ক্লিক করুন"
            : "কল করুন — ডায়ালার খুলবে এবং reschedule ফর্মও দেখা যাবে"
        }
      >
        {handled ? <CheckIcon /> : <CallIcon />}
        {handled ? "কল হয়েছে" : "কল করুন"}
      </a>
      {open ? (
        <RescheduleDialog
          leadId={leadId}
          leadName={leadName}
          currentFollowUpDate={currentFollowUpDate}
          currentStatus={currentStatus}
          history={history}
          onClose={() => {
            setOpen(false);
            triggerRef.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

function RescheduleDialog({
  leadId,
  leadName,
  currentFollowUpDate,
  currentStatus,
  history,
  onClose,
}: Omit<CallButtonProps, "phone" | "handled"> & { onClose: () => void }) {
  const actionWithId = rescheduleFollowUp.bind(null, leadId);
  const [state, formAction, isPending] = useActionState(
    actionWithId,
    INITIAL_RESCHEDULE_FORM_STATE,
  );

  useEffect(() => {
    if (state.success) onClose();
  }, [state.success, onClose]);

  const reversedHistory = [...history].reverse();

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`Follow-up reschedule — ${leadName}`}
      description={
        'কল শেষে কাস্টমার নতুন date ও Status দিলে এখানে entry করুন — এটা submit করলেই কল সম্পন্ন হিসেবে গণ্য হবে; ফর্ম পূরণ না করলে কল হয়নি বলে ধরা হবে। Status "Won" করলে Customers পাতায় নিয়ে যাবে। পুরনো তারিখ history-তে থেকে যাবে।'
      }
      formAction={formAction}
      footer={
        <>
          <ModalCancelButton />
          <Button type="submit" variant="primary" disabled={isPending}>
            {isPending ? "..." : "Update করুন"}
          </Button>
        </>
      }
    >
      <Field label="বর্তমান follow-up date">
        <input value={toDateInputValue(currentFollowUpDate)} disabled className={inputClass} />
      </Field>

      <Field
        label="Status (কলের ফলাফল)"
        htmlFor="status"
        hint='"New" ও "Contacted" এখানে বাছাই করা যায় না — সিস্টেম নিজে থেকেই ঠিক করে (প্রথম কলে "New" থেকে "Contacted" হয়ে যায়)। এই লিডের ক্ষেত্রে কল করার সুনির্দিষ্ট ফলাফল থাকলে বেছে নিন, নাহলে অপরিবর্তিত রাখুন।'
        error={state.fieldErrors.status}
      >
        <select
          id="status"
          name="status"
          defaultValue={isCallOutcomeStatus(currentStatus) ? currentStatus : ""}
          className={inputClass}
        >
          <option value="">— অপরিবর্তিত রাখুন —</option>
          {CALL_OUTCOME_STATUSES.map((status) => (
            <option key={status} value={status}>
              {LEAD_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="নতুন follow-up date"
        htmlFor="followUpDate"
        error={state.fieldErrors.followUpDate}
      >
        <input
          id="followUpDate"
          name="followUpDate"
          type="date"
          defaultValue={todayAsDateInputValue()}
          required
          className={inputClass}
        />
      </Field>

      <Field label="Note (ঐচ্ছিক)" htmlFor="note">
        <input
          id="note"
          name="note"
          placeholder="যেমন: কাস্টমার আবার কল করতে বলেছে"
          className={inputClass}
        />
      </Field>

      <Field label="History">
        <div className="max-h-32 overflow-y-auto rounded-lg border border-line px-3 py-2 text-xs text-muted">
          {reversedHistory.length === 0
            ? "কোনো history নেই"
            : reversedHistory.map((entry, index) => (
                <div key={index} className="mb-1 last:mb-0">
                  {toDateInputValue(entry.date)}
                  <span className="text-muted"> — entry: {toDateInputValue(entry.setOn)}</span>
                  {entry.note ? ` · ${entry.note}` : ""}
                </div>
              ))}
        </div>
      </Field>

      {state.error ? (
        <Callout tone="error" role="alert">
          {state.error}
        </Callout>
      ) : null}
    </Modal>
  );
}
