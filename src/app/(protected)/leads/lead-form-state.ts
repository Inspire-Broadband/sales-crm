/**
 * Split out from `actions.ts` because a `"use server"` file may only export
 * async functions (every other export — types, constants — makes Next.js
 * fail the build with "A 'use server' file can only export async
 * functions"). `LeadForm` (a client component) needs this shape and the
 * initial value for `useActionState`, so it lives in its own plain module.
 */
export interface LeadFormState {
  error: string | null;
  fieldErrors: Record<string, string>;
}

export const INITIAL_LEAD_FORM_STATE: LeadFormState = { error: null, fieldErrors: {} };
