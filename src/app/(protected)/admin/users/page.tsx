import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listUsers } from "@/lib/admin-users/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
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

  const users = await listUsers();

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Admin Users</h1>
          <p className="text-sm text-muted">CRM-এ লগইন করতে পারবে এমন সব User এখানে ম্যানেজ করুন</p>
        </div>
        <Link
          href="/admin/users/new"
          className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark"
        >
          + নতুন User
        </Link>
      </div>

      <div className="overflow-x-auto rounded border border-line bg-card">
        {users.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">এখনও কোনো User নেই</p>
        ) : (
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Username</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Linked Sales person</th>
                <th className="px-4 py-3 font-medium">Password status</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium text-ink">{user.name}</td>
                  <td className="px-4 py-3 text-ink">{user.username}</td>
                  <td className="px-4 py-3 text-ink">{user.role.name}</td>
                  <td className="px-4 py-3 text-ink">{user.linkedSalesPerson?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted">
                    {user.mustChangePassword ? "Change required" : "OK"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/admin/users/${user.id}/edit`}
                        className="text-xs font-semibold text-signal hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteUserButton
                        id={user.id}
                        name={user.name}
                        isSelf={user.id === ctx.userId}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
