import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { getUserById } from "@/lib/admin-users/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { listRoleOptions } from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { listAllSalesPeopleOptions } from "@/lib/team/queries";
import { updateUserAction } from "../../actions";
import { UserForm } from "../../user-form";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.ADMIN_USERS, "view");

  const { id } = await params;
  const [user, roles, salesPeople] = await Promise.all([
    getUserById(id),
    listRoleOptions(),
    listAllSalesPeopleOptions(),
  ]);

  if (!user) notFound();

  const updateUserWithId = updateUserAction.bind(null, user.id);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">User সম্পাদনা করুন</h1>
      <UserForm
        user={{
          id: user.id,
          name: user.name,
          username: user.username,
          roleId: user.role.id,
          linkedSalesPersonId: user.linkedSalesPerson?.id ?? null,
        }}
        roles={roles}
        salesPeople={salesPeople}
        action={updateUserWithId}
        submitLabel="আপডেট করুন"
      />
    </div>
  );
}
