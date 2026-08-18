"use client";

import { deleteUserAction } from "./actions";

/**
 * Small confirm-then-delete form, bound to a single user's id — mirrors
 * `DeleteLeadButton`/`DeleteSalesPersonButton`. Disabled (not merely
 * hidden) for the currently signed-in user's own row — `deleteUserAction`
 * already refuses server-side, this just avoids a pointless round trip.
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
  if (isSelf) {
    return (
      <span className="rounded p-1.5 text-xs text-muted" title="নিজের account নিজে মুছে ফেলা যাবে না">
        মুছুন
      </span>
    );
  }

  return (
    <form
      action={deleteUserAction.bind(null, id)}
      onSubmit={(event) => {
        if (!window.confirm(`"${name}" — এই User টি মুছে ফেলতে চান?`)) {
          event.preventDefault();
        }
      }}
    >
      <button
        type="submit"
        aria-label="Delete"
        className="rounded p-1.5 text-muted transition-colors hover:bg-coral-tint hover:text-coral"
      >
        মুছুন
      </button>
    </form>
  );
}
