"use client";

import { deleteLead } from "./actions";

/** Small confirm-then-delete form, bound to a single lead's id. */
export function DeleteLeadButton({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={deleteLead.bind(null, id)}
      onSubmit={(event) => {
        if (!window.confirm(`"${name}" — এই Lead টি মুছে ফেলতে চান?`)) {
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
