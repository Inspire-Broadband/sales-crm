"use client";

/**
 * Small "×" delete control shared by the Area and Booth Location lists —
 * same confirm-then-delete-form shape as `DeleteLeadButton`
 * (`src/app/(protected)/leads/delete-lead-button.tsx`), just rendered as an
 * inline chip suffix instead of a table-row action (matches the
 * prototype's `.role-tab` chips, `reference/inspire-broadband-crm.html`
 * ~line 1633).
 */
export function DeleteReferenceItemButton({
  id,
  name,
  action,
}: {
  id: string;
  name: string;
  action: (id: string) => Promise<void>;
}) {
  return (
    <form
      action={action.bind(null, id)}
      onSubmit={(event) => {
        if (!window.confirm(`"${name}" মুছে ফেলতে চান?`)) {
          event.preventDefault();
        }
      }}
      className="inline"
    >
      <button
        type="submit"
        aria-label={`Delete ${name}`}
        className="ml-1.5 font-bold text-muted opacity-60 transition-opacity hover:opacity-100"
      >
        ×
      </button>
    </form>
  );
}
