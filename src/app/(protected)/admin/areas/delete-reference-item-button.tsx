import { ConfirmActionButton } from "@/components/ui/confirm-action-button";

/**
 * "×" delete control shared by the Area and Booth Location chip lists
 * (matches the prototype's chips, `reference/inspire-broadband-crm.html`
 * ~line 1633). Same confirmation dialog as every other delete in the app —
 * see `ConfirmActionButton`.
 */
export function DeleteReferenceItemButton({
  id,
  name,
  action,
  kind,
}: {
  id: string;
  name: string;
  action: (id: string) => Promise<void>;
  kind: string;
}) {
  return (
    <ConfirmActionButton
      action={action.bind(null, id)}
      trigger="chip"
      triggerLabel={`${name} মুছুন`}
      title={`${kind} মুছে ফেলবেন?`}
      description={`"${name}" আর suggestion তালিকায় দেখা যাবে না।`}
    />
  );
}
