import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { listRoleOptions } from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { listAllSalesPeopleOptions } from "@/lib/team/queries";
import { createUserAction } from "../actions";
import { UserForm } from "../user-form";

export default async function NewUserPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.ADMIN_USERS, "view");

  const [roles, salesPeople] = await Promise.all([listRoleOptions(), listAllSalesPeopleOptions()]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">নতুন User যোগ করুন</h1>
      <UserForm
        action={createUserAction}
        roles={roles}
        salesPeople={salesPeople}
        submitLabel="যোগ করুন"
      />
    </div>
  );
}
