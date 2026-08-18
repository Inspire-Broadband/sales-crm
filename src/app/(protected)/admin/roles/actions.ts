"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import {
  createRoleWithAllOff,
  deleteRole as deleteRoleQuery,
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
