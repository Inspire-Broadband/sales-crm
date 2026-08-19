import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { getUserById } from "@/lib/admin-users/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { listRoleOptions } from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { listAllSalesPeopleOptions } from "@/lib/team/queries";
import { updateUserAction } from "../../actions";
import { UserForm } from "../../user-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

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
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="User সম্পাদনা করুন" />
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
      <Link
        href="/admin/users"
        className="self-start text-xs font-semibold text-signal-dark hover:underline"
      >
        &larr; Admin Users-এ ফিরে যান
      </Link>
    </PageShell>
  );
}
