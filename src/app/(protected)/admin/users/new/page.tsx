import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { listRoleOptions } from "@/lib/roles/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { listAllSalesPeopleOptions } from "@/lib/team/queries";
import { createUserAction } from "../actions";
import { UserForm } from "../user-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

export default async function NewUserPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.ADMIN_USERS, "view");

  const [roles, salesPeople] = await Promise.all([listRoleOptions(), listAllSalesPeopleOptions()]);

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="নতুন User যোগ করুন" />
      <UserForm
        action={createUserAction}
        roles={roles}
        salesPeople={salesPeople}
        submitLabel="যোগ করুন"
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
