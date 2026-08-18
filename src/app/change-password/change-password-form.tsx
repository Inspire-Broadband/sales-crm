"use client";

import { useActionState } from "react";
import { changePasswordAction, type ChangePasswordFormState } from "./actions";

const initialState: ChangePasswordFormState = { error: null };

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(changePasswordAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="currentPassword" className="text-sm font-medium text-ink-soft">
          বর্তমান Password
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className="rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="newPassword" className="text-sm font-medium text-ink-soft">
          নতুন Password
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          className="rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="confirmPassword" className="text-sm font-medium text-ink-soft">
          নতুন Password আবার লিখুন
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          className="rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal"
        />
      </div>

      {state.error ? (
        <div role="alert" className="rounded bg-coral-tint px-3 py-2 text-sm text-coral">
          {state.error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="mt-1 w-full rounded bg-signal px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-signal-dark disabled:opacity-60"
      >
        {isPending ? "..." : "Password পরিবর্তন করুন"}
      </button>
    </form>
  );
}
