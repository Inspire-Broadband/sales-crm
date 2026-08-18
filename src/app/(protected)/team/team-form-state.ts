/**
 * Split out from `actions.ts` because a `"use server"` file may only export
 * async functions — same reason `src/app/(protected)/leads/lead-form-state.ts`
 * and `.../customers/customer-form-state.ts` exist as their own modules.
 * `SalesPersonForm` (a client component) needs this shape and the initial
 * value for `useActionState`.
 */
export interface SalesPersonFormState {
  error: string | null;
  fieldErrors: Record<string, string>;
}

export const INITIAL_SALES_PERSON_FORM_STATE: SalesPersonFormState = {
  error: null,
  fieldErrors: {},
};
