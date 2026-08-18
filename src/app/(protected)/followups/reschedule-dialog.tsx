"use client";

import { useActionState, useEffect, useState } from "react";
import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";
import { rescheduleFollowUp } from "./actions";
import { INITIAL_RESCHEDULE_FORM_STATE } from "./followup-form-state";

const inputClass =
  "rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal";
const labelClass = "text-sm font-medium text-ink-soft";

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
 * "Call / Reschedule" control for a Follow-ups row
 * (`src/app/(protected)/followups/page.tsx`) — opens a modal that mirrors
 * the prototype's `rescheduleModal()`/`saveReschedule()`
 * (`reference/inspire-broadband-crm.html`, ~line 2413): current date shown
 * read-only, a new date + optional note, and the full history list.
 *
 * The dialog is only mounted while `open`, so each open gets a fresh
 * `useActionState` — that's what lets `RescheduleDialog`'s `success`
 * `useEffect` (below) close it reliably on a *second* successful submit in
 * a row without extra bookkeeping: a freshly-mounted form always starts at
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

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded border border-line px-2.5 py-1 text-xs font-semibold text-signal transition-colors hover:bg-signal-tint"
      >
        রিশিডিউল
      </button>
      {open ? (
        <RescheduleDialog
          leadId={leadId}
          leadName={leadName}
          currentFollowUpDate={currentFollowUpDate}
          history={history}
          onClose={() => setOpen(false)}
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Follow-up reschedule — ${leadName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
    >
      <form
        action={formAction}
        className="flex w-full max-w-md flex-col gap-4 rounded bg-card p-6 shadow-lg"
      >
        <div>
          <h3 className="text-base font-semibold text-ink">Follow-up reschedule — {leadName}</h3>
          <p className="mt-1 text-xs text-muted">
            কাস্টমার নতুন date দিলে এখানে entry করুন, পুরনো তারিখ history-তে থেকে যাবে
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>বর্তমান follow-up date</label>
          <input
            value={toDateInputValue(currentFollowUpDate)}
            disabled
            className={`${inputClass} bg-paper text-muted`}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass} htmlFor="followUpDate">
            নতুন follow-up date
          </label>
          <input
            id="followUpDate"
            name="followUpDate"
            type="date"
            defaultValue={todayAsDateInputValue()}
            required
            className={inputClass}
          />
          {state.fieldErrors.followUpDate ? (
            <p className="text-xs text-coral">{state.fieldErrors.followUpDate}</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass} htmlFor="note">
            Note (ঐচ্ছিক)
          </label>
          <input
            id="note"
            name="note"
            placeholder="যেমন: কাস্টমার আবার কল করতে বলেছে"
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className={labelClass}>History</span>
          <div className="max-h-32 overflow-y-auto rounded border border-line px-3 py-2 text-xs text-muted">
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
        </div>

        {state.error ? (
          <div role="alert" className="rounded bg-coral-tint px-3 py-2 text-sm text-coral">
            {state.error}
          </div>
        ) : null}

        <div className="mt-2 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-paper"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "..." : "Update করুন"}
          </button>
        </div>
      </form>
    </div>
  );
}
