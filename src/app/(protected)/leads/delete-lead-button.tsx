import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { deleteLead } from "./actions";

/**
 * Delete control for a Leads row. Task 13 moved the confirmation from
 * `window.confirm` to the app's focus-trapped `Modal` (see
 * `ConfirmActionButton`), which also let this stop being a Client
 * Component of its own — it now just binds the action and hands it over.
 *
 * Whether it renders at all is the *page's* decision, from
 * `hasPermission(ctx, Feature.LEADS, "delete")` — Task 10's review noted
 * these buttons rendered unconditionally and only failed at submit time.
 */
export function DeleteLeadButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmActionButton
      action={deleteLead.bind(null, id)}
      trigger="icon"
      triggerLabel={`${name} — Lead মুছুন`}
      title="Lead মুছে ফেলবেন?"
      description={`"${name}" — এই Lead টি তালিকা থেকে সরে যাবে।`}
    />
  );
}
