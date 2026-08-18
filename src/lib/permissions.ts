import { redirect } from "next/navigation";
import type { Feature } from "@/generated/prisma/enums";
import type { UserContext } from "@/lib/scope";

export type PermissionAction = "view" | "read" | "write" | "delete";

/**
 * Thrown by `requirePermission` when the current user's role lacks the
 * requested action on the requested feature. Callers (built in later
 * tasks) catch this to redirect to a "not allowed" page or return an HTTP
 * 403, so it carries the `feature`/`action` that failed rather than just a
 * message string.
 */
export class ForbiddenError extends Error {
  readonly feature: Feature;
  readonly action: PermissionAction;

  constructor(feature: Feature, action: PermissionAction) {
    super(`Forbidden: role lacks "${action}" permission on feature "${feature}"`);
    this.name = "ForbiddenError";
    this.feature = feature;
    this.action = action;
  }
}

/**
 * Pure permission check over an already-loaded `UserContext` — no I/O, no
 * database calls. `ctx.role.permissions` is expected to carry the full
 * 10-feature matrix (see `prisma/seed-data.ts` / Task 2), one row per
 * `Feature`, so a matching row should always be found; if a role were ever
 * missing a row for `feature` (shouldn't happen per the seeded convention),
 * this treats that as "no access" rather than throwing.
 */
export function hasPermission(
  ctx: UserContext,
  feature: Feature,
  action: PermissionAction,
): boolean {
  const permission = ctx.role.permissions.find((entry) => entry.feature === feature);
  return permission?.[action] ?? false;
}

/**
 * Asserts `hasPermission(ctx, feature, action)`, throwing `ForbiddenError`
 * if it's false. Returns nothing on success (i.e. "did not throw" is the
 * success signal), matching the "guard clause at the top of a handler"
 * usage pattern later tasks will use it for.
 */
export function requirePermission(
  ctx: UserContext,
  feature: Feature,
  action: PermissionAction,
): void {
  if (!hasPermission(ctx, feature, action)) {
    throw new ForbiddenError(feature, action);
  }
}

/**
 * Page-level guard for Server Components (Task 10's retrofit): the same
 * check as `requirePermission`, but redirects to `/forbidden` instead of
 * letting `ForbiddenError` propagate uncaught into the nearest error
 * boundary. Every protected page in this app already redirects explicitly
 * on an auth failure (`if (!ctx) redirect("/login")`), so this mirrors that
 * existing convention rather than relying on Next's error-boundary
 * serialization, which — per Next's docs — only preserves the thrown
 * error's `message` in development; in production a Server Component error
 * is replaced with a generic message before it reaches the client, which
 * would make a `ForbiddenError` indistinguishable from any other crash if
 * the UI tried to detect it that way.
 *
 * Not used inside Server Actions — those return a typed `FormState` error
 * instead (see e.g. `src/app/(protected)/leads/actions.ts`), matching the
 * `SCOPE_ERROR_STATE` pattern Task 8 already established for a different
 * kind of write-side rejection.
 */
export function requirePermissionOrRedirect(
  ctx: UserContext,
  feature: Feature,
  action: PermissionAction,
): void {
  try {
    requirePermission(ctx, feature, action);
  } catch (error) {
    if (error instanceof ForbiddenError) {
      redirect("/forbidden");
    }
    throw error;
  }
}
