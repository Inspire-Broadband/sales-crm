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
