import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { deleteCustomer } from "./actions";

/** Delete control for a Customers row — see `DeleteLeadButton` for the shared rationale. */
export function DeleteCustomerButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmActionButton
      action={deleteCustomer.bind(null, id)}
      trigger="icon"
      triggerLabel={`${name} — Customer মুছুন`}
      title="Customer মুছে ফেলবেন?"
      description={`"${name}" — এই Customer টি তালিকা থেকে সরে যাবে।`}
    />
  );
}
