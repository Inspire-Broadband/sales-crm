import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { PageHeader, PageShell } from "@/components/ui/layout";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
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

  const canWrite = hasPermission(ctx, Feature.ROLE_MANAGEMENT, "write");
  const canDelete = hasPermission(ctx, Feature.ROLE_MANAGEMENT, "delete");

  const roles = await listRolesWithPermissions();

  return (
    <PageShell>
      <PageHeader
        title="Role Management"
        description={
          canWrite
            ? 'প্রতিটি Role-এর জন্য প্রতিটি feature-এ View, Read, Write ও Delete পারমিশন আলাদাভাবে নিয়ন্ত্রণ করুন — পরিবর্তন করার পর "Save" বাটনে চাপ দিন'
            : "প্রতিটি Role-এর permission এখানে দেখা যাচ্ছে — পরিবর্তনের permission আপনার নেই।"
        }
      />
      <RoleEditor initialRoles={roles} canWrite={canWrite} canDelete={canDelete} />
    </PageShell>
  );
}
