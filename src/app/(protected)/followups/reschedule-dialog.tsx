"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { RescheduleIcon } from "@/components/ui/icons";
import { Callout } from "@/components/ui/layout";
import { Modal, ModalCancelButton } from "@/components/ui/modal";
import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";
import { rescheduleFollowUp } from "./actions";
import { INITIAL_RESCHEDULE_FORM_STATE } from "./followup-form-state";

interface HistoryEntry {
  date: Date;
  setOn: Date;
  note: string | null;
}

interface RescheduleButtonProps {
  leadId: string;
  leadName: string;
  currentFollowUpDate: Date;
  history: HistoryEntry[];
}

/**
 * "Reschedule" control for a Follow-ups row
 * (`src/app/(protected)/followups/page.tsx`) — mirrors the prototype's
 * `rescheduleModal()`/`saveReschedule()`
 * (`reference/inspire-broadband-crm.html`, ~line 2413): current date shown
 * read-only, a new date + optional note, and the full history list.
 *
 * Task 13 moved it onto the shared Radix-backed `Modal`, so it now traps
 * focus, closes on Escape, and returns focus to this trigger — the
 * hand-rolled `fixed inset-0` version it replaces did none of that.
 *
 * The dialog body is only mounted while `open`, so each open gets a fresh
 * `useActionState` — that's what lets the `success` `useEffect` below close
 * it reliably on a *second* successful submit in a row without extra
 * bookkeeping: a freshly-mounted form always starts at
 * `INITIAL_RESCHEDULE_FORM_STATE.success === false`, so the flip to `true`
 * always fires the effect once, every time.
 */
export function RescheduleButton({
  leadId,
  leadName,
  currentFollowUpDate,
  history,
}: RescheduleButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  /**
   * Radix restores focus to the trigger when its `Dialog.Root` closes — but
   * here the whole `RescheduleDialog` (Root included) unmounts in the same
   * commit, so that restore never runs and focus falls back to `<body>`.
   * Verified in the browser before this was added: pressing Escape left
   * `document.activeElement === document.body`, which drops a keyboard user
   * back to the top of the page instead of the row they were working on.
   */
  return (
    <>
      <Button ref={triggerRef} variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <RescheduleIcon />
        রিশিডিউল
      </Button>
      {open ? (
        <RescheduleDialog
          leadId={leadId}
          leadName={leadName}
          currentFollowUpDate={currentFollowUpDate}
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
  history,
  onClose,
}: RescheduleButtonProps & { onClose: () => void }) {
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
      description="কাস্টমার নতুন date দিলে এখানে entry করুন, পুরনো তারিখ history-তে থেকে যাবে"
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
