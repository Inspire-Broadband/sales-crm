"use client";

import { deleteCustomer } from "./actions";

/** Small confirm-then-delete form, bound to a single customer's id. */
export function DeleteCustomerButton({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={deleteCustomer.bind(null, id)}
      onSubmit={(event) => {
        if (!window.confirm(`"${name}" — এই Customer টি মুছে ফেলতে চান?`)) {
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
