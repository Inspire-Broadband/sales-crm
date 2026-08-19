import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { deleteSalesPerson } from "./actions";

/**
 * Delete control for a Sales team row — see `DeleteLeadButton` for the
 * shared rationale.
 *
 * `hasLinkedUser` disables the control with a visible reason instead of
 * letting the click reach the server action and silently no-op — same
 * "disable with `disabledReason` up front" idiom `DeleteUserButton`
 * (`admin/users/delete-user-button.tsx`) uses for its own self-delete
 * guard. `deleteSalesPerson` (`./actions.ts`) still refuses server-side
 * regardless of this prop — this is only the UI hint, never the actual
 * enforcement.
 */
export function DeleteSalesPersonButton({
  id,
  name,
  hasLinkedUser,
}: {
  id: string;
  name: string;
  hasLinkedUser: boolean;
}) {
  return (
    <ConfirmActionButton
      action={deleteSalesPerson.bind(null, id)}
      trigger="icon"
      triggerLabel={`${name} — Sales person মুছুন`}
      title="Sales person মুছে ফেলবেন?"
      description={`"${name}" — এই Sales person কে তালিকা থেকে সরানো হবে।`}
      disabledReason={
        hasLinkedUser
          ? "এই Sales person-এর সাথে একটি User account যুক্ত — মুছে ফেলার আগে সেই User-কে অন্য Sales person-এ সরান বা মুছে ফেলুন"
          : undefined
      }
    />
  );
}
