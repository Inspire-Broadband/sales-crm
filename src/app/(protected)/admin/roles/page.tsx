import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { listRolesWithPermissions } from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { RoleEditor } from "./role-editor";

/**
 * Administration → Role Management: the 10-feature × 4-permission grid,
 * one role at a time, with a role selector tab strip, an explicit "Save"
 * (nothing persists until clicked — see `role-editor.tsx`), "+ নতুন Role",
 * and role deletion (rejected if it would delete the last role — see
 * `@/lib/roles/queries.ts`'s `deleteRole`). Mirrors the prototype's
 * `renderRoleManagement()` (`reference/inspire-broadband-crm.html`, ~line
 * 1662).
 */
export default async function RoleManagementPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.ROLE_MANAGEMENT, "view");

  const roles = await listRolesWithPermissions();

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Role Management</h1>
        <p className="text-sm text-muted">
          প্রতিটি Role-এর জন্য প্রতিটি feature-এ View, Read, Write ও Delete পারমিশন আলাদাভাবে
          নিয়ন্ত্রণ করুন — পরিবর্তন করার পর &quot;Save&quot; বাটনে চাপ দিন
        </p>
      </div>
      <RoleEditor initialRoles={roles} />
    </div>
  );
}
