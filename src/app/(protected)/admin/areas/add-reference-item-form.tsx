"use client";

import { useState, useTransition, type FormEvent } from "react";

const inputClass =
  "flex-1 rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal";

/**
 * "Add" half of the Area/Booth Location admin lists
 * (`src/app/(protected)/admin/areas/page.tsx`) — mirrors the prototype's
 * `addArea`/`addBooth` (`reference/inspire-broadband-crm.html`, ~line
 * 1042): trims, ignores an empty submit, and clears the input afterward.
 *
 * Calls `action` (the `"use server"` `addArea`/`addBoothLocation`) directly
 * from an `onSubmit` handler rather than passing it as a plain `<form
 * action>`, since a plain form action can't clear a *controlled* input
 * (needed here for the "clear on submit" behavior) the way `createLead`'s
 * redirect-on-success sidesteps the problem for the Lead form.
 */
export function AddReferenceItemForm({
  action,
  placeholder,
}: {
  action: (formData: FormData) => Promise<void>;
  placeholder: string;
}) {
  const [value, setValue] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;

    const formData = new FormData();
    formData.set("name", trimmed);
    startTransition(async () => {
      await action(formData);
      setValue("");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        className={inputClass}
      />
      <button
        type="submit"
        disabled={isPending}
        className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        + যোগ করুন
      </button>
    </form>
  );
}
