"use server";

import { signOut } from "@/auth";

/**
 * Sidebar/topbar logout (Task 13). A Server Action rather than a link
 * because NextAuth's `signOut` must clear the session cookie server-side;
 * `src/app/change-password/actions.ts` has its own copy for the
 * change-password screen, which lives outside the `(protected)` group and
 * so cannot import from here.
 */
export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
