"use client";

import { useActionState } from "react";
import { INITIAL_USER_FORM_STATE, type UserFormState } from "./user-form-state";
import { Button } from "@/components/ui/button";
import { fieldErrorClass, inputClass, labelClass } from "@/components/ui/field";
import { Callout } from "@/components/ui/layout";

export interface UserFormValues {
  id: string;
  name: string;
  username: string;
  roleId: string;
  linkedSalesPersonId: string | null;
}

interface UserFormProps {
  user?: UserFormValues;
  roles: { id: string; name: string }[];
  salesPeople: { id: string; name: string }[];
  action: (state: UserFormState, formData: FormData) => Promise<UserFormState>;
  submitLabel: string;
}

/**
 * Task 13: the input/label styling now comes from the shared design system
 * (`@/components/ui/field`) instead of a per-form copy of the same class
 * string — four forms had drifted into four near-identical definitions.
 * `fieldClass` stays local: it's just this form's row spacing.
 */
const fieldClass = "flex flex-col gap-1.5";

/** Create/edit form for a `User` — password is required on create, optional ("leave blank to keep") on edit, and never pre-filled/echoed back. */
export function UserForm({ user, roles, salesPeople, action, submitLabel }: UserFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_USER_FORM_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className={fieldClass}>
        <label className={labelClass} htmlFor="name">
          Name
        </label>
        <input
          id="name"
          name="name"
          defaultValue={user?.name ?? ""}
          placeholder="যেমন: Rahim Uddin"
          required
          className={inputClass}
        />
        {state.fieldErrors.name ? (
          <p className={fieldErrorClass}>{state.fieldErrors.name}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="username">
          Username
        </label>
        <input
          id="username"
          name="username"
          defaultValue={user?.username ?? ""}
          placeholder="যেমন: rahim"
          required
          className={inputClass}
        />
        {state.fieldErrors.username ? (
          <p className={fieldErrorClass}>{state.fieldErrors.username}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="password">
          Password{" "}
          {user ? (
            <span className="font-normal text-muted">(পরিবর্তন না করলে ফাঁকা রাখুন)</span>
          ) : null}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder={user ? "নতুন password (ঐচ্ছিক)" : "কমপক্ষে ৬ ক্যারেক্টার"}
          required={!user}
          className={inputClass}
        />
        {state.fieldErrors.password ? (
          <p className={fieldErrorClass}>{state.fieldErrors.password}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="roleId">
          Role
        </label>
        <select
          id="roleId"
          name="roleId"
          defaultValue={user?.roleId ?? ""}
          required
          className={inputClass}
        >
          <option value="" disabled>
            — বাছাই করুন —
          </option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
        {state.fieldErrors.roleId ? (
          <p className={fieldErrorClass}>{state.fieldErrors.roleId}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="linkedSalesPersonId">
          Linked Sales person <span className="font-normal text-muted">(ঐচ্ছিক)</span>
        </label>
        <select
          id="linkedSalesPersonId"
          name="linkedSalesPersonId"
          defaultValue={user?.linkedSalesPersonId ?? ""}
          className={inputClass}
        >
          <option value="">— কোনোটি না —</option>
          {salesPeople.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted">
          একটি Sales person-এর সাথে link করলে সেই User শুধু তার নিজের Lead/Customer/Team ডেটা দেখতে
          পাবে।
        </p>
      </div>

      {state.error ? (
        <Callout tone="error" role="alert">
          {state.error}
        </Callout>
      ) : null}

      <div className="mt-2 flex justify-end gap-3">
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? "..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
