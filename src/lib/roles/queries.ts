import { Prisma } from "@/generated/prisma/client";
import { Feature } from "@/generated/prisma/enums";
import type { PermissionAction } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { RolePermissionsValues } from "@/lib/validation/role";
import { ALL_FEATURES } from "../../../prisma/seed-data";

export interface PermissionFlags {
  view: boolean;
  read: boolean;
  write: boolean;
  delete: boolean;
}

export interface RoleWithPermissions {
  id: string;
  name: string;
  createdAt: Date;
  permissions: (PermissionFlags & { feature: Feature })[];
}

export type RoleMutationResult =
  | { ok: true; role: { id: string; name: string } }
  | { ok: false; error: string };

export type RoleDeleteResult = { ok: true } | { ok: false; error: string };

const DUPLICATE_ROLE_NAME_MESSAGE = "এই নামে আগে থেকেই একটি Role আছে।";
const LAST_ROLE_MESSAGE = "সবশেষ Role মুছে ফেলা যাবে না — সবসময় অন্তত একটি Role থাকতে হবে।";
const ROLE_STILL_ASSIGNED_MESSAGE =
  "এই Role এখনও কোনো User-কে assign করা আছে — মুছে ফেলার আগে তাদের অন্য Role-এ সরান।";

function isUniqueNameViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

/**
 * All ten `Feature`s, each with every flag `false` — the "+ নতুন Role"
 * default (Task 10's brief: "creates a new role with all permissions off
 * by default"). Pure and DB-free so it's directly unit-testable without a
 * live Postgres connection, unlike `createRoleWithAllOff` below which
 * actually writes the rows.
 */
export function buildAllOffPermissionRows(): (PermissionFlags & { feature: Feature })[] {
  return ALL_FEATURES.map((feature) => ({
    feature,
    view: false,
    read: false,
    write: false,
    delete: false,
  }));
}

/**
 * Is it safe to delete a role given `totalRoleCount` roles currently exist?
 * Pure and DB-free — `deleteRole` below is the I/O wrapper that counts the
 * real `Role` table and calls this. Split out the same way
 * `canManageSalesPeople` (`@/lib/team/queries.ts`) separates a pure
 * decision from the query that feeds it, so "can't delete the last role"
 * is testable with a plain number instead of seeding/clearing a real table.
 */
export function canDeleteRole(totalRoleCount: number): boolean {
  return totalRoleCount > 1;
}

/**
 * Does `roleId` currently grant `action` on `feature`? A real Postgres read
 * against the live `Permission` table (not the caller's own, possibly
 * stale, `UserContext.role.permissions` snapshot) — used by
 * `updateUserAction`'s self-lockout guard
 * (`app/(protected)/admin/users/actions.ts`) to check the *new* role being
 * assigned, not the caller's current one, before letting an admin
 * reassign their own account. `null` (row missing, or role doesn't exist)
 * reads as "no", same as `hasPermission`'s (`@/lib/permissions.ts`)
 * "missing row treated as no access" convention.
 */
export async function roleHasPermission(
  roleId: string,
  feature: Feature,
  action: PermissionAction,
): Promise<boolean> {
  const permission = await prisma.permission.findUnique({
    where: { roleId_feature: { roleId, feature } },
  });
  return permission?.[action] ?? false;
}

/**
 * Does `roleId` grant BOTH `view` and `write` on `feature`? Used by
 * `updateUserAction`'s self-lockout guard
 * (`app/(protected)/admin/users/actions.ts`) to require the *target* role
 * retain enough ADMIN_USERS access for the calling admin to both SEE and
 * USE the feature after reassigning themselves to it — not just `write`
 * alone. `/admin/users` (`admin/users/page.tsx`) gates the whole page on
 * the VIEW permission, so a role with `write` but not `view` would pass a
 * write-only check yet still redirect the admin away from the page
 * entirely, with no in-app path back (Final-review re-review finding: the
 * prior write-only guard missed this).
 */
export async function roleHasFullAccess(roleId: string, feature: Feature): Promise<boolean> {
  const [hasView, hasWrite] = await Promise.all([
    roleHasPermission(roleId, feature, "view"),
    roleHasPermission(roleId, feature, "write"),
  ]);
  return hasView && hasWrite;
}

/**
 * Pure in-memory counterpart of `roleHasPermission`, over an
 * already-in-hand `RolePermissionsValues` payload rather than a database
 * read — used by `saveRolePermissions`'s self-lockout guard
 * (`app/(protected)/admin/roles/actions.ts`) to check whether the *edits
 * about to be saved* would strip `action` on `feature` from the role being
 * saved, before those edits ever reach `updateRolePermissions`. Same
 * "missing row (shouldn't happen — `rolePermissionsSchema` requires all
 * ten) reads as no access" convention as `roleHasPermission`.
 */
export function permissionRowsGrant(
  rows: RolePermissionsValues,
  feature: Feature,
  action: PermissionAction,
): boolean {
  return rows.find((row) => row.feature === feature)?.[action] ?? false;
}

/**
 * Does `rows` grant BOTH `view` and `write` on `feature`? Used by
 * `saveRolePermissions`'s self-lockout guard
 * (`app/(protected)/admin/roles/actions.ts`) to require the calling
 * admin's own role retain enough ROLE_MANAGEMENT access to both SEE and
 * USE Role Management after the save — not just `write` alone.
 * `/admin/roles` (`admin/roles/page.tsx`) gates the whole page on the VIEW
 * permission, and `role-editor.tsx` lets `view` be toggled off
 * independently of `write`, so a write-only check let an admin save
 * `{view: false, write: true}` on ROLE_MANAGEMENT for their own role — it
 * would pass a write-only guard, but the page's view gate would then
 * redirect them away from Role Management entirely, with no in-app path
 * back (Final-review re-review finding: the prior write-only guard missed
 * this). Same DB-free/pure counterpart relationship to `roleHasFullAccess`
 * as `permissionRowsGrant` has to `roleHasPermission`.
 */
export function permissionRowsGrantFully(rows: RolePermissionsValues, feature: Feature): boolean {
  return permissionRowsGrant(rows, feature, "view") && permissionRowsGrant(rows, feature, "write");
}

/** `{id, name}` for every `Role` — the Admin Users form's "Role" `<select>` options. */
export async function listRoleOptions() {
  return prisma.role.findMany({
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });
}

/** Every `Role` with its full permission matrix, ordered by `createdAt` (oldest — i.e. the seeded defaults — first). */
export async function listRolesWithPermissions(): Promise<RoleWithPermissions[]> {
  const roles = await prisma.role.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      permissions: {
        select: { feature: true, view: true, read: true, write: true, delete: true },
      },
    },
  });

  // Sort each role's permission rows into ALL_FEATURES order so the grid
  // renders features in a stable, predictable order regardless of
  // whatever order Postgres happens to return them in.
  return roles.map((role) => ({
    ...role,
    permissions: [...role.permissions].sort(
      (a, b) => ALL_FEATURES.indexOf(a.feature) - ALL_FEATURES.indexOf(b.feature),
    ),
  }));
}

/**
 * Creates a new `Role` plus its full 10-row Permission matrix (all `false`
 * — see `buildAllOffPermissionRows`), in one transaction so a role never
 * exists with a partial/missing permission matrix even momentarily.
 * Returns `{ ok: false }` (not a thrown error) for a duplicate name — same
 * "expected failure, not a crash" contract as
 * `@/lib/customers/prisma-errors.ts`'s duplicate-name+phone handling.
 */
export async function createRoleWithAllOff(name: string): Promise<RoleMutationResult> {
  try {
    const role = await prisma.$transaction(async (tx) => {
      const created = await tx.role.create({ data: { name } });
      await tx.permission.createMany({
        data: buildAllOffPermissionRows().map((row) => ({ ...row, roleId: created.id })),
      });
      return created;
    });
    return { ok: true, role: { id: role.id, name: role.name } };
  } catch (error) {
    if (isUniqueNameViolation(error)) {
      return { ok: false, error: DUPLICATE_ROLE_NAME_MESSAGE };
    }
    throw error;
  }
}

const ROLE_NO_LONGER_EXISTS_MESSAGE =
  "এই Role আর নেই — সম্ভবত অন্য কেউ এটি মুছে ফেলেছে। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।";

/**
 * Overwrites one role's entire permission matrix from the Role Management
 * grid's "Save" button — `rows` is expected to already be
 * `rolePermissionsSchema`-validated (10 rows, one per Feature, no gaps/
 * dupes) by the caller (`app/admin/roles/actions.ts`). Upserts on the
 * `[roleId, feature]` unique constraint, same as `prisma/seed.ts`'s own
 * seeding loop, so this is safe to call repeatedly.
 *
 * Returns `{ ok: false }` (not a thrown error) when `roleId` no longer
 * exists — `Permission.roleId` is a required FK, so an upsert against a
 * deleted role fails with P2003. This is a real scenario, not just
 * defensive paranoia: the Role Management grid (`role-editor.tsx`) holds
 * local unsaved edits per role, so a role deleted by this same
 * browser tab (or another admin) in between loading the page and clicking
 * Save would otherwise surface as an unhandled server-action rejection —
 * same "expected failure, not a crash" contract as
 * `createRoleWithAllOff`/`deleteRole` above.
 */
export async function updateRolePermissions(
  roleId: string,
  rows: RolePermissionsValues,
): Promise<RoleDeleteResult> {
  try {
    await prisma.$transaction(
      rows.map((row) =>
        prisma.permission.upsert({
          where: { roleId_feature: { roleId, feature: row.feature } },
          create: {
            roleId,
            feature: row.feature,
            view: row.view,
            read: row.read,
            write: row.write,
            delete: row.delete,
          },
          update: { view: row.view, read: row.read, write: row.write, delete: row.delete },
        }),
      ),
    );
    return { ok: true };
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return { ok: false, error: ROLE_NO_LONGER_EXISTS_MESSAGE };
    }
    throw error;
  }
}

/**
 * Deletes a `Role`, rejecting with a clear `{ ok: false, error }` instead
 * of touching the database at all when it would leave zero roles behind
 * (`canDeleteRole`), or when the role is still referenced by any `User`
 * (`User.roleId` is a required FK with no `onDelete` override, so Postgres
 * would otherwise reject the delete with an opaque P2003) — a linked
 * `User` must be reassigned to a different role first.
 *
 * The count-then-delete isn't perfectly race-proof under concurrent
 * deletes of two different roles down to the last one (a real concern only
 * if multiple admins are deleting roles at the exact same moment), but a
 * DB-level "at least one row must always exist" constraint isn't
 * expressible as a simple Postgres CHECK, and this app's single small
 * admin-panel usage pattern doesn't warrant an advisory lock for it.
 */
export async function deleteRole(id: string): Promise<RoleDeleteResult> {
  const totalRoleCount = await prisma.role.count();
  if (!canDeleteRole(totalRoleCount)) {
    return { ok: false, error: LAST_ROLE_MESSAGE };
  }

  try {
    await prisma.role.delete({ where: { id } });
    return { ok: true };
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return { ok: false, error: ROLE_STILL_ASSIGNED_MESSAGE };
    }
    throw error;
  }
}
