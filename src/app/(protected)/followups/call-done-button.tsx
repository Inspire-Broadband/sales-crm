import { Button } from "@/components/ui/button";
import { CallIcon, CheckIcon } from "@/components/ui/icons";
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
      <Button
        type="submit"
        size="sm"
        variant={isDoneToday ? "secondary" : "secondary"}
        className={
          isDoneToday ? "border-green bg-green-tint text-ink hover:bg-green-tint" : undefined
        }
        title={
          isDoneToday
            ? "আজকে কল করা হয়েছে — আবার ক্লিক করলে পূর্বাবস্থায় ফিরবে"
            : "কল করা হয়ে গেলে ক্লিক করুন"
        }
      >
        {isDoneToday ? <CheckIcon /> : <CallIcon />}
        {isDoneToday ? "কল হয়েছে" : "কল করুন"}
      </Button>
    </form>
  );
}
