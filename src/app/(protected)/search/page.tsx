import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import {
  CONNECTION_STATUS_BADGE_CLASSES,
  CONNECTION_STATUS_LABELS,
} from "@/lib/customers/constants";
import { formatDate } from "@/lib/format";
import { LEAD_STATUS_BADGE_CLASSES, LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { searchScoped } from "@/lib/search/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { SearchBox } from "./search-box";

/**
 * Global Search — scoped `Lead`/`Customer` results in one combined view
 * (two sections, both driven by the same query), matching the prototype's
 * single search box (`renderSearch()`, `reference/inspire-broadband-crm.html`
 * ~line 1484) rather than separate Lead-search / Customer-search pages.
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.SEARCH, "view");

  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const { leads, customers } = await searchScoped(ctx, query);
  const hasResults = leads.length > 0 || customers.length > 0;

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Search</h1>
        <p className="text-sm text-muted">
          নাম, মোবাইল নম্বর অথবা এলাকা দিয়ে Lead ও Customer খুঁজুন
        </p>
      </div>

      <div className="max-w-xl">
        <SearchBox initialQuery={query} />
      </div>

      {!query ? (
        <p className="rounded border border-line bg-card p-8 text-center text-sm text-muted">
          নাম, মোবাইল নম্বর অথবা এলাকা লিখুন — উপরে খুঁজুন বক্সে টাইপ করলে ফলাফল এখানে দেখা যাবে
        </p>
      ) : !hasResults ? (
        <p className="rounded border border-line bg-card p-8 text-center text-sm text-muted">
          কোনো ফলাফল পাওয়া যায়নি — অন্য নাম, নম্বর বা এলাকা দিয়ে চেষ্টা করুন
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {leads.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">Leads ({leads.length})</h2>
              <div className="overflow-x-auto rounded border border-line bg-card">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Area</th>
                      <th className="px-4 py-3 font-medium">Sales person</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Added date</th>
                      <th className="px-4 py-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((lead) => (
                      <tr key={lead.id} className="border-b border-line last:border-0">
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{lead.name}</div>
                          <div className="text-xs text-muted">{lead.phone}</div>
                        </td>
                        <td className="px-4 py-3 text-ink">{lead.area || "—"}</td>
                        <td className="px-4 py-3 text-ink">{lead.salesPerson?.name ?? "—"}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${LEAD_STATUS_BADGE_CLASSES[lead.status]}`}
                          >
                            {LEAD_STATUS_LABELS[lead.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted">
                          {formatDate(lead.entryDate)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/leads/${lead.id}/edit`}
                            className="text-xs font-semibold text-signal hover:underline"
                          >
                            দেখুন
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {customers.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">Customers ({customers.length})</h2>
              <div className="overflow-x-auto rounded border border-line bg-card">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Area</th>
                      <th className="px-4 py-3 font-medium">Sales person</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Join date</th>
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
                        <td className="px-4 py-3 text-ink">{customer.area || "—"}</td>
                        <td className="px-4 py-3 text-ink">{customer.salesPerson?.name ?? "—"}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${CONNECTION_STATUS_BADGE_CLASSES[customer.connStatus]}`}
                          >
                            {CONNECTION_STATUS_LABELS[customer.connStatus]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted">
                          {formatDate(customer.joinDate)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/customers/${customer.id}/edit`}
                            className="text-xs font-semibold text-signal hover:underline"
                          >
                            দেখুন
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
