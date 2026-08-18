"use client";

import { useActionState } from "react";
import { INITIAL_SALES_PERSON_FORM_STATE, type SalesPersonFormState } from "./team-form-state";

export interface SalesPersonFormValues {
  id: string;
  name: string;
  phone: string | null;
}

interface SalesPersonFormProps {
  salesPerson?: SalesPersonFormValues;
  /** The target-month `<input type="month">` should open on — the currently-selected Team page month. */
  defaultTargetMonth: string;
  /** This salesperson's existing target for `defaultTargetMonth`, if any — mirrors the prototype's `spModal`'s `existingTarget`. */
  existingTargetAmount?: number;
  /** Every month this salesperson has ever had a target for, newest first — the prototype's `spModal`'s "Target history" list. */
  targetHistory?: { month: string; targetAmount: number }[];
  action: (state: SalesPersonFormState, formData: FormData) => Promise<SalesPersonFormState>;
  submitLabel: string;
}

const inputClass =
  "rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal";
const labelClass = "text-sm font-medium text-ink-soft";
const fieldClass = "flex flex-col gap-1";

export function SalesPersonForm({
  salesPerson,
  defaultTargetMonth,
  existingTargetAmount,
  targetHistory,
  action,
  submitLabel,
}: SalesPersonFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_SALES_PERSON_FORM_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className={fieldClass}>
        <label className={labelClass} htmlFor="name">
          Name
        </label>
        <input
          id="name"
          name="name"
          defaultValue={salesPerson?.name ?? ""}
          placeholder="যেমন: Mintu"
          required
          className={inputClass}
        />
        {state.fieldErrors.name ? (
          <p className="text-xs text-coral">{state.fieldErrors.name}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="phone">
          Phone
        </label>
        <input
          id="phone"
          name="phone"
          defaultValue={salesPerson?.phone ?? ""}
          placeholder="017XXXXXXXX"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="targetMonth">
            টার্গেট মাস
          </label>
          <input
            id="targetMonth"
            name="targetMonth"
            type="month"
            defaultValue={defaultTargetMonth}
            required
            className={inputClass}
          />
          {state.fieldErrors.month ? (
            <p className="text-xs text-coral">{state.fieldErrors.month}</p>
          ) : null}
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="targetAmount">
            ঐ মাসের Target (Tk)
          </label>
          <input
            id="targetAmount"
            name="targetAmount"
            type="number"
            min={0}
            step={1}
            defaultValue={existingTargetAmount ?? ""}
            placeholder="20000"
            className={inputClass}
          />
          {state.fieldErrors.targetAmount ? (
            <p className="text-xs text-coral">{state.fieldErrors.targetAmount}</p>
          ) : null}
        </div>
      </div>

      {targetHistory && targetHistory.length > 0 ? (
        <div className={fieldClass}>
          <span className={labelClass}>আগের মাসগুলোর Target history</span>
          <div className="max-h-28 overflow-y-auto rounded border border-line px-3 py-2">
            {targetHistory.map((t) => (
              <div key={t.month} className="text-xs text-muted">
                {t.month}: Tk {t.targetAmount.toLocaleString("en-US")}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {state.error ? (
        <div role="alert" className="rounded bg-coral-tint px-3 py-2 text-sm text-coral">
          {state.error}
        </div>
      ) : null}

      <div className="mt-2 flex justify-end gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="rounded bg-signal px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
