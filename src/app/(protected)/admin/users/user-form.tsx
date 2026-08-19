"use client";

import { useActionState } from "react";
import { INITIAL_USER_FORM_STATE, type UserFormState } from "./user-form-state";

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

const inputClass =
  "rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal";
const labelClass = "text-sm font-medium text-ink-soft";
const fieldClass = "flex flex-col gap-1";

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
          <p className="text-xs text-coral">{state.fieldErrors.name}</p>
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
          <p className="text-xs text-coral">{state.fieldErrors.username}</p>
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
          <p className="text-xs text-coral">{state.fieldErrors.password}</p>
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
          <p className="text-xs text-coral">{state.fieldErrors.roleId}</p>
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
