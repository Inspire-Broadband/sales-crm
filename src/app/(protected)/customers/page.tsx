import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import {
  CONNECTION_STATUS_BADGE_CLASSES,
  CONNECTION_STATUS_LABELS,
} from "@/lib/customers/constants";
import { listScopedCustomers } from "@/lib/customers/queries";
import { formatDate, formatMoney } from "@/lib/format";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { DeleteCustomerButton } from "./delete-customer-button";

export default async function CustomersPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.CUSTOMERS, "view");

  const customers = await listScopedCustomers(ctx);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Customers</h1>
          <p className="text-sm text-muted">
            স্থায়ী কাস্টমার লিস্ট — Won lead থেকে অটো যোগ হয়, চাইলে নিজেও যোগ করতে পারেন
          </p>
        </div>
        <Link
          href="/customers/new"
          className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark"
        >
          + নতুন Customer
        </Link>
      </div>

      <div className="overflow-x-auto rounded border border-line bg-card">
        {customers.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">
            এখনও কোনো Customer নেই — একটি Lead-কে Won করলে সে এখানে চলে আসবে
          </p>
        ) : (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Area / Package</th>
                <th className="px-4 py-3 font-medium">Monthly bill</th>
                <th className="px-4 py-3 font-medium">Sales person</th>
                <th className="px-4 py-3 font-medium">Join date</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{customer.name}</div>
                    <div className="text-xs text-muted">{customer.phone}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-ink">{customer.area || "—"}</div>
                    <div className="text-xs text-muted">{customer.package || ""}</div>
                  </td>
                  <td className="px-4 py-3 text-ink">{formatMoney(customer.bill)}</td>
                  <td className="px-4 py-3 text-ink">{customer.salesPerson?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted">{formatDate(customer.joinDate)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${CONNECTION_STATUS_BADGE_CLASSES[customer.connStatus]}`}
                    >
                      {CONNECTION_STATUS_LABELS[customer.connStatus]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/customers/${customer.id}/edit`}
                        className="text-xs font-semibold text-signal hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteCustomerButton id={customer.id} name={customer.name} />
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
