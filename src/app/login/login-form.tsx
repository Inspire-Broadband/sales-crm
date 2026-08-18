"use client";

import { useActionState } from "react";
import { loginAction, type LoginFormState } from "./actions";

const initialState: LoginFormState = { error: null };

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      <div className="flex flex-col gap-1">
        <label htmlFor="username" className="text-sm font-medium text-ink-soft">
          Username
        </label>
        <input
          id="username"
          name="username"
          placeholder="username"
          autoComplete="username"
          required
          className="rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-sm font-medium text-ink-soft">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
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
        {isPending ? "..." : "Login"}
      </button>
    </form>
  );
}
