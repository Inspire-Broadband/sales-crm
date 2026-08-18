/**
 * Split out from `actions.ts` because a `"use server"` file may only
 * export async functions — same reason every other feature's
 * `*-form-state.ts` module exists (`src/app/(protected)/leads/lead-form-state.ts`,
 * `.../team/team-form-state.ts`, etc). `UserForm` (a client component)
 * needs this shape and the initial value for `useActionState`.
 */
export interface UserFormState {
  error: string | null;
  fieldErrors: Record<string, string>;
}

export const INITIAL_USER_FORM_STATE: UserFormState = { error: null, fieldErrors: {} };
