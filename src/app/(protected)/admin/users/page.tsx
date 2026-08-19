import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, type DataTableRow } from "@/components/ui/data-table";
import { PlusIcon } from "@/components/ui/icons";
import { PageHeader, PageShell } from "@/components/ui/layout";
import { listUsers } from "@/lib/admin-users/queries";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { DeleteUserButton } from "./delete-user-button";

/**
 * Administration → Admin Users: CRUD for the `User` table (name, username,
 * password, role, optional linked Sales person). Mirrors the
 * Leads/Customers/Team list pages' layout — a table with Edit/Delete per
 * row and a "+ নতুন User" link to the create form.
 */
export default async function AdminUsersPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.ADMIN_USERS, "view");

  const canWrite = hasPermission(ctx, Feature.ADMIN_USERS, "write");
  const canDelete = hasPermission(ctx, Feature.ADMIN_USERS, "delete");

  const users = await listUsers();

  const columns = [
    { id: "name", header: "Name" },
    { id: "username", header: "Username" },
    { id: "role", header: "Role" },
    { id: "linked", header: "Linked Sales person" },
    { id: "password", header: "Password status" },
    ...(canWrite || canDelete
      ? [{ id: "actions", header: "", sortable: false, align: "right" as const }]
      : []),
  ];

  const rows: DataTableRow[] = users.map((user) => ({
    id: user.id,
    searchText: [user.name, user.username, user.role.name, user.linkedSalesPerson?.name]
      .filter(Boolean)
      .join(" "),
    sortValues: [
      user.name,
      user.username,
      user.role.name,
      user.linkedSalesPerson?.name ?? "",
      user.mustChangePassword ? 0 : 1,
      "",
    ],
    cells: [
      <span key="n" className="font-semibold text-ink">
        {user.name}
      </span>,
      <span key="u" className="text-ink">
        {user.username}
      </span>,
      <Badge key="r" tone="neutral">
        {user.role.name}
      </Badge>,
      <span key="l" className="text-ink">
        {user.linkedSalesPerson?.name ?? "—"}
      </span>,
      user.mustChangePassword ? (
        <Badge key="p" tone="amber" dot>
          Change required
        </Badge>
      ) : (
        <Badge key="p" tone="green" dot>
          OK
        </Badge>
      ),
      ...(canWrite || canDelete
        ? [
            <div key="act" className="flex items-center justify-end gap-1">
              {canWrite ? (
                <Link
                  href={`/admin/users/${user.id}/edit`}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-signal-dark transition-colors hover:bg-signal-tint"
                >
                  Edit
                </Link>
              ) : null}
              {canDelete ? (
                <DeleteUserButton id={user.id} name={user.name} isSelf={user.id === ctx.userId} />
              ) : null}
            </div>,
          ]
        : []),
    ],
  }));

  return (
    <PageShell>
      <PageHeader
        title="Admin Users"
        description="CRM-এ লগইন করতে পারবে এমন সব User এখানে ম্যানেজ করুন"
        actions={
          canWrite ? (
            <ButtonLink href="/admin/users/new" variant="primary">
              <PlusIcon />
              নতুন User
            </ButtonLink>
          ) : null
        }
      />

      <DataTable
        columns={columns}
        rows={rows}
        minWidth="760px"
        filterPlaceholder="নাম বা username দিয়ে ফিল্টার"
        emptyMessage="এখনও কোনো User নেই"
      />
    </PageShell>
  );
}
