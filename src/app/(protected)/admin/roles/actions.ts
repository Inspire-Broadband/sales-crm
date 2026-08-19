"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import {
  createRoleWithAllOff,
  deleteRole as deleteRoleQuery,
  permissionRowsGrantFully,
  updateRolePermissions,
  type RoleDeleteResult,
  type RoleMutationResult,
} from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { rolePermissionsSchema, roleNameSchema } from "@/lib/validation/role";

const PERMISSION_ERROR: RoleMutationResult = {
  ok: false,
  error: "এই কাজটি করার permission আপনার নেই।",
};

const SELF_ROLE_MANAGEMENT_LOCKOUT_ERROR =
  "নিজের বর্তমান Role থেকে Role Management-এর view বা write অনুমতি বাদ দেওয়া যাবে না — এতে আপনি নিজেই আর Role Management দেখতে বা পরিচালনা করতে পারবেন না।";

/**
 * "+ নতুন Role": creates a role with all permissions off (Task 10's
 * brief). Called directly from a client component (`role-editor.tsx`) with
 * a plain string, not through a `<form action>` — same "Server Action
 * called like a normal async function" pattern `saveRolePermissions`/
 * `deleteRole` below use, since the Role Management UI is one interactive
 * client component, not a sequence of separate form posts.
 */
export async function createRole(name: string): Promise<RoleMutationResult> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ROLE_MANAGEMENT, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR;
    throw error;
  }

  const parsed = roleNameSchema.safeParse({ name });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Role-এর নাম সঠিক নয়।" };
  }

  const result = await createRoleWithAllOff(parsed.data.name);
  if (result.ok) {
    revalidatePath("/admin/roles");
  }
  return result;
}

/**
 * Persists the Role Management grid's edits for one role — only called on
 * an explicit "Save" click (`role-editor.tsx` keeps every checkbox change
 * in local component state until then), matching the brief's "changes are
 * not persisted until Save is clicked" rule.
 */
export async function saveRolePermissions(
  roleId: string,
  permissions: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ROLE_MANAGEMENT, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return { ok: false, error: "এই কাজটি করার permission আপনার নেই।" };
    }
    throw error;
  }

  const parsed = rolePermissionsSchema.safeParse(permissions);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Permission ডেটা সঠিক নয়।" };
  }

  // Self-lockout guard: reject a Save that would strip ROLE_MANAGEMENT
  // view or write access from the role the CALLING admin currently holds —
  // mirrors deleteUserAction's self-delete guard and deleteRole's
  // last-role guard in closing off a self-lockout path those didn't cover.
  // Only applies when the role being saved is the caller's own current
  // role; an admin editing a *different* role's permissions (including
  // stripping that other role's ROLE_MANAGEMENT access entirely) is
  // unaffected.
  //
  // Requires BOTH view and write, not just write: `/admin/roles` (this
  // feature's own page) gates on the VIEW permission
  // (`requirePermissionOrRedirect(ctx, Feature.ROLE_MANAGEMENT, "view")` in
  // `admin/roles/page.tsx`), and `role-editor.tsx` lets every flag —
  // including `view` — be toggled freely. A write-only check let an admin
  // save `ROLE_MANAGEMENT: {view: false, write: true}` on their own role —
  // the guard would pass, but the page's view gate would then redirect
  // them away from Role Management entirely, with no in-app path back (and,
  // since re-seeding no longer resets Permission rows on restart, no
  // restart-based recovery either).
  if (
    roleId === ctx.role.id &&
    !permissionRowsGrantFully(parsed.data, Feature.ROLE_MANAGEMENT)
  ) {
    return { ok: false, error: SELF_ROLE_MANAGEMENT_LOCKOUT_ERROR };
  }

  const result = await updateRolePermissions(roleId, parsed.data);
  if (result.ok) {
    revalidatePath("/admin/roles");
  }
  return result;
}

/** Rejects (with a clear error, not a crash) if this would delete the last remaining role. */
export async function deleteRole(roleId: string): Promise<RoleDeleteResult> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ROLE_MANAGEMENT, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return { ok: false, error: "এই কাজটি করার permission আপনার নেই।" };
    }
    throw error;
  }

  const result = await deleteRoleQuery(roleId);
  if (result.ok) {
    revalidatePath("/admin/roles");
  }
  return result;
}
