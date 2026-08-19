"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Feature } from "@/generated/prisma/enums";
import { createUser, deleteUser, updateUser } from "@/lib/admin-users/queries";
import { hashPassword } from "@/lib/auth/password";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { roleHasFullAccess } from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { createUserSchema, updateUserSchema } from "@/lib/validation/user";
import type { UserFormState } from "./user-form-state";

const PERMISSION_ERROR_STATE: UserFormState = {
  error: "এই কাজটি করার permission আপনার নেই।",
  fieldErrors: {},
};

const SELF_ROLE_LOCKOUT_STATE: UserFormState = {
  error:
    "আপনি নিজের Role এমন একটি Role-এ পরিবর্তন করতে পারবেন না যেখানে Admin Users পরিচালনার অনুমতি নেই — এতে নিজেকেই Admin Users থেকে বাদ পড়তে হবে।",
  fieldErrors: { roleId: "এই Role-এ নিজেকে পরিবর্তন করা যাবে না" },
};

function readUserFormData(formData: FormData) {
  return {
    name: formData.get("name"),
    username: formData.get("username"),
    password: formData.get("password"),
    roleId: formData.get("roleId"),
    linkedSalesPersonId: formData.get("linkedSalesPersonId"),
  };
}

/** First field-level error per field name — same helper shape as every other feature's `actions.ts`. */
function fieldErrorsOf(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export async function createUserAction(
  _prevState: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR_STATE;
    throw error;
  }

  const parsed = createUserSchema.safeParse(readUserFormData(formData));
  if (!parsed.success) {
    return { error: "ফর্মটি সঠিকভাবে পূরণ করুন।", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;

  const passwordHash = await hashPassword(data.password);
  const result = await createUser({
    name: data.name,
    username: data.username,
    passwordHash,
    roleId: data.roleId,
    linkedSalesPersonId: data.linkedSalesPersonId ?? null,
  });

  if (!result.ok) {
    return { error: result.error, fieldErrors: { username: result.error } };
  }

  revalidatePath("/admin/users");
  redirect("/admin/users");
}

/** Bind the user id first (`updateUserAction.bind(null, id)`) for `useActionState`. */
export async function updateUserAction(
  id: string,
  _prevState: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR_STATE;
    throw error;
  }

  const parsed = updateUserSchema.safeParse(readUserFormData(formData));
  if (!parsed.success) {
    return { error: "ফর্মটি সঠিকভাবে পূরণ করুন।", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;

  // Self-lockout guard: mirrors deleteUserAction's self-delete guard and
  // deleteRole's last-role guard — closes the path those didn't cover, an
  // admin reassigning their OWN account to a role that can't manage Admin
  // Users, with no recovery path once seeding no longer resets Permission
  // rows on restart (see prisma/seed.ts). Checks the *target* role's actual
  // ADMIN_USERS permissions, not "is this the same role" — switching to a
  // different role that still carries both view and write on ADMIN_USERS
  // is fine.
  //
  // Requires BOTH view and write, not just write: `/admin/users` (this
  // feature's own page) gates on the VIEW permission
  // (`requirePermissionOrRedirect(ctx, Feature.ADMIN_USERS, "view")` in
  // `admin/users/page.tsx`), not write. A write-only check let an admin
  // save a role with `ADMIN_USERS: {view: false, write: true}` on
  // themselves — the guard would pass, but the page's view gate would then
  // redirect them away from Admin Users entirely, with no in-app path back.
  if (id === ctx.userId && !(await roleHasFullAccess(data.roleId, Feature.ADMIN_USERS))) {
    return SELF_ROLE_LOCKOUT_STATE;
  }

  const passwordHash = data.password ? await hashPassword(data.password) : undefined;
  const result = await updateUser(id, {
    name: data.name,
    username: data.username,
    passwordHash,
    roleId: data.roleId,
    linkedSalesPersonId: data.linkedSalesPersonId ?? null,
  });

  if (!result.ok) {
    return { error: result.error, fieldErrors: { username: result.error } };
  }

  revalidatePath("/admin/users");
  redirect("/admin/users");
}

/**
 * Bind the user id (`deleteUserAction.bind(null, id)`) for use as a
 * `<form action>` — same pattern as `deleteLead`/`deleteCustomer`/
 * `deleteSalesPerson`. Additionally refuses to delete the currently signed
 * in user's own account (comparing `id` to `ctx.userId`) — not something
 * the brief explicitly asks for, but deleting your own only Admin-capable
 * account while using it would lock the whole app out of Admin Users/Role
 * Management with no recovery path short of a direct DB edit.
 */
export async function deleteUserAction(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/users");
    throw error;
  }

  if (id === ctx.userId) {
    redirect("/admin/users");
  }

  await deleteUser(id);
  revalidatePath("/admin/users");
  redirect("/admin/users");
}
