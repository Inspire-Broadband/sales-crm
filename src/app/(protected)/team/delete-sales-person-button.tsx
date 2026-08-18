"use client";

import { deleteSalesPerson } from "./actions";

/** Small confirm-then-delete form, bound to a single sales person's id — mirrors `DeleteLeadButton`. */
export function DeleteSalesPersonButton({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={deleteSalesPerson.bind(null, id)}
      onSubmit={(event) => {
        if (!window.confirm(`"${name}" — এই Sales person কে মুছে ফেলতে চান?`)) {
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
