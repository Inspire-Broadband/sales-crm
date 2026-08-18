import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * Form-control styling (Task 13) — the prototype's `.field` rules
 * (`reference/inspire-broadband-crm.html`, ~line 275).
 *
 * Exported as class *strings* rather than wrapper components on purpose:
 * the forms built in Tasks 6-9 are already `useActionState` forms with
 * `name`/`defaultValue`/`aria-describedby` wiring that works, and swapping
 * every `<input>` for a `<Field>` component would mean rewriting that
 * wiring for no user-visible gain. The polish pass here is "make them all
 * look the same", which a shared class string does exactly.
 *
 * Note the deliberate absence of `outline-none`: earlier tasks paired it
 * with `focus:border-signal`, which leaves keyboard users with a 1px
 * border change as their only focus cue. `globals.css` now supplies a
 * global `:focus-visible` ring, so these keep the border-colour change as
 * a *mouse-and-keyboard* affordance and let the ring do the rest.
 */
export const inputClass =
  "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-signal disabled:bg-paper disabled:text-muted";

export const selectClass = `${inputClass} cursor-pointer`;

/** Compact variant for filter bars — the prototype's `.filters select`. */
export const filterControlClass =
  "cursor-pointer rounded-lg border border-line bg-card px-3 py-1.5 text-sm text-ink focus:border-signal";

export const labelClass = "text-xs font-semibold text-ink-soft";

export const fieldErrorClass = "text-xs font-medium text-coral";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label className={labelClass} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      {error ? <p className={fieldErrorClass}>{error}</p> : null}
    </div>
  );
}
