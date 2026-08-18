/**
 * Split out from `actions.ts` because a `"use server"` file may only export
 * async functions — same reason `src/app/(protected)/leads/lead-form-state.ts`
 * exists as its own module. `CustomerForm` (a client component) needs this
 * shape and the initial value for `useActionState`.
 */
export interface CustomerFormState {
  error: string | null;
  fieldErrors: Record<string, string>;
}

export const INITIAL_CUSTOMER_FORM_STATE: CustomerFormState = { error: null, fieldErrors: {} };
