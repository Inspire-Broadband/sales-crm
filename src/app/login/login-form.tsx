"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Callout } from "@/components/ui/layout";
import { loginAction, type LoginFormState } from "./actions";

const initialState: LoginFormState = { error: null };

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-3.5 text-left">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      <Field label="Username" htmlFor="username">
        <input
          id="username"
          name="username"
          placeholder="username"
          autoComplete="username"
          required
          className={inputClass}
        />
      </Field>

      <Field label="Password" htmlFor="password">
        <input
          id="password"
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </Field>

      {state.error ? (
        <Callout tone="error" role="alert">
          {state.error}
        </Callout>
      ) : null}

      <Button type="submit" variant="primary" disabled={isPending} className="mt-1 w-full">
        {isPending ? "..." : "Login"}
      </Button>
    </form>
  );
}
