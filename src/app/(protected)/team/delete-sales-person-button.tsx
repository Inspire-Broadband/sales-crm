import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { deleteSalesPerson } from "./actions";

/** Delete control for a Sales team row — see `DeleteLeadButton` for the shared rationale. */
export function DeleteSalesPersonButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmActionButton
      action={deleteSalesPerson.bind(null, id)}
      trigger="icon"
      triggerLabel={`${name} — Sales person মুছুন`}
      title="Sales person মুছে ফেলবেন?"
      description={`"${name}" — এই Sales person কে তালিকা থেকে সরানো হবে।`}
    />
  );
}
