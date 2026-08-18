"use client";

import { toggleCallDone } from "./actions";

/**
 * "Call done" toggle for a Follow-ups row — bound `<form>` around
 * `toggleCallDone` (see that action's doc comment in `./actions.ts` for
 * why it's a toggle, not a one-way mark). No confirm dialog: unlike
 * delete, toggling `calledOn` is cheap to undo with a second click.
 */
export function CallDoneButton({ id, isDoneToday }: { id: string; isDoneToday: boolean }) {
  return (
    <form action={toggleCallDone.bind(null, id)}>
      <button
        type="submit"
        title={
          isDoneToday
            ? "আজকে কল করা হয়েছে — আবার ক্লিক করলে পূর্বাবস্থায় ফিরবে"
            : "কল করা হয়ে গেলে ক্লিক করুন"
        }
        className={
          isDoneToday
            ? "rounded border border-green bg-green-tint px-2.5 py-1 text-xs font-semibold text-green"
            : "rounded border border-line px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-paper"
        }
      >
        {isDoneToday ? "✓ কল হয়েছে" : "কল করুন"}
      </button>
    </form>
  );
}
