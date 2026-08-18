/**
 * Split out from `actions.ts` for the same reason `lead-form-state.ts` is:
 * a `"use server"` file may only export async functions, and the
 * reschedule dialog (a client component) needs this shape plus the
 * `useActionState` initial value.
 */
export interface RescheduleFormState {
  error: string | null;
  fieldErrors: Record<string, string>;
  /**
   * `true` only on the state produced by a just-succeeded submit — lets
   * `reschedule-dialog.tsx` close itself via a `useEffect` on this flip
   * from `false` (the initial state, and every validation-error state) to
   * `true`, without needing to distinguish "still on the initial state"
   * from "failed" any other way.
   */
  success: boolean;
}

export const INITIAL_RESCHEDULE_FORM_STATE: RescheduleFormState = {
  error: null,
  fieldErrors: {},
  success: false,
};
