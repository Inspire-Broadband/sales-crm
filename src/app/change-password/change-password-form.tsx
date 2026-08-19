"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Callout } from "@/components/ui/layout";
import { changePasswordAction, type ChangePasswordFormState } from "./actions";

const initialState: ChangePasswordFormState = { error: null };

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(changePasswordAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-3.5 text-left">
      <Field label="বর্তমান Password" htmlFor="currentPassword">
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </Field>

      <Field label="নতুন Password" htmlFor="newPassword">
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          className={inputClass}
        />
      </Field>

      <Field label="নতুন Password আবার লিখুন" htmlFor="confirmPassword">
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          className={inputClass}
        />
      </Field>

      {state.error ? (
        <Callout tone="error" role="alert">
          {state.error}
        </Callout>
      ) : null}

      <Button type="submit" variant="primary" disabled={isPending} className="mt-1 w-full">
        {isPending ? "..." : "Password পরিবর্তন করুন"}
      </Button>
    </form>
  );
}
