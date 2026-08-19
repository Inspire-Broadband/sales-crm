import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { deleteUserAction } from "./actions";

/**
 * Delete control for an Admin Users row.
 *
 * The signed-in user's own row keeps an inert placeholder rather than
 * disappearing: `deleteUserAction` already refuses server-side, and showing
 * *why* ("নিজের account নিজে মুছে ফেলা যাবে না") is more useful than a
 * silently missing button in a column where every other row has one. That
 * is different from a missing `delete` permission, where the affordance is
 * hidden outright by the page.
 */
export function DeleteUserButton({
  id,
  name,
  isSelf,
}: {
  id: string;
  name: string;
  isSelf: boolean;
}) {
  return (
    <ConfirmActionButton
      action={deleteUserAction.bind(null, id)}
      trigger="icon"
      triggerLabel={`${name} — User মুছুন`}
      title="User মুছে ফেলবেন?"
      description={`"${name}" — এই User আর CRM-এ লগইন করতে পারবেন না।`}
      disabledReason={isSelf ? "নিজের account নিজে মুছে ফেলা যাবে না" : undefined}
    />
  );
}
