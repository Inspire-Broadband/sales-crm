import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { DataTable, type DataTableRow } from "@/components/ui/data-table";
import { EmptyState, PageHeader, PageShell } from "@/components/ui/layout";
import { ConnectionStatusBadge, LeadStatusBadge } from "@/components/ui/status-badge";
import { CONNECTION_STATUS_ORDER } from "@/lib/customers/constants";
import { formatDate, toDateInputValue } from "@/lib/format";
import { LEAD_STATUS_ORDER } from "@/lib/leads/constants";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { searchScoped } from "@/lib/search/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { SearchBox } from "./search-box";

const RESULT_COLUMNS = [
  { id: "name", header: "Customer" },
  { id: "area", header: "Area" },
  { id: "salesPerson", header: "Sales person" },
  { id: "status", header: "Status" },
  { id: "date", header: "Date" },
  { id: "actions", header: "", sortable: false, align: "right" as const },
];

/**
 * Global Search — scoped `Lead`/`Customer` results in one combined view
 * (two sections, both driven by the same query), matching the prototype's
 * single search box (`renderSearch()`, `reference/inspire-broadband-crm.html`
 * ~line 1484) rather than separate Lead-search / Customer-search pages.
 *
 * A role can legitimately be allowed to search while being denied one of
 * the two record types — `canOpenLeads`/`canOpenCustomers` (that entity's
 * own `view` permission) gate not just the "দেখুন" link but the entire
 * result set for that entity: the Lead section is skipped outright when
 * `!canOpenLeads`, and likewise for Customers. A role holding only
 * `SEARCH.view` (e.g. a hypothetical "search-only receptionist" custom
 * role — the three seeded default roles never hit this gap, since they
 * always grant SEARCH together with LEADS/CUSTOMERS or neither, but custom
 * roles are a shipped feature with all-off defaults) must not see result
 * ROWS — name, phone, area, salesperson, status — for a record type it
 * can't otherwise view, even with the "দেখুন" link hidden. Matches
 * `@/lib/backup/json.ts`'s established standard of picking the strictly
 * narrower permission gate for exactly this kind of reasoning.
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.SEARCH, "view");

  const canOpenLeads = hasPermission(ctx, Feature.LEADS, "view");
  const canOpenCustomers = hasPermission(ctx, Feature.CUSTOMERS, "view");

  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const { leads, customers } = await searchScoped(ctx, query, {
    includeLeads: canOpenLeads,
    includeCustomers: canOpenCustomers,
  });
  const hasResults = leads.length > 0 || customers.length > 0;
  const someSectionSuppressed = query !== "" && (!canOpenLeads || !canOpenCustomers);

  const leadRows: DataTableRow[] = leads.map((lead) => ({
    id: lead.id,
    searchText: [lead.name, lead.phone, lead.area].filter(Boolean).join(" "),
    sortValues: [
      lead.name,
      lead.area ?? "",
      lead.salesPerson?.name ?? "",
      LEAD_STATUS_ORDER.indexOf(lead.status),
      toDateInputValue(lead.entryDate),
      "",
    ],
    cells: [
      <div key="n">
        <div className="font-semibold text-ink">{lead.name}</div>
        <div className="text-xs text-muted">{lead.phone}</div>
      </div>,
      <span key="a" className="text-ink">
        {lead.area || "—"}
      </span>,
      <span key="sp" className="text-ink">
        {lead.salesPerson?.name ?? "—"}
      </span>,
      <LeadStatusBadge key="st" status={lead.status} />,
      <span key="d" className="text-xs text-muted">
        {formatDate(lead.entryDate)}
      </span>,
      canOpenLeads ? (
        <Link
          key="act"
          href={`/leads/${lead.id}/edit`}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-signal-dark transition-colors hover:bg-signal-tint"
        >
          দেখুন
        </Link>
      ) : (
        <span key="act" />
      ),
    ],
  }));

  const customerRows: DataTableRow[] = customers.map((customer) => ({
    id: customer.id,
    searchText: [customer.name, customer.phone, customer.area].filter(Boolean).join(" "),
    sortValues: [
      customer.name,
      customer.area ?? "",
      customer.salesPerson?.name ?? "",
      CONNECTION_STATUS_ORDER.indexOf(customer.connStatus),
      toDateInputValue(customer.joinDate),
      "",
    ],
    cells: [
      <div key="n">
        <div className="font-semibold text-ink">{customer.name}</div>
        <div className="text-xs text-muted">{customer.phone}</div>
      </div>,
      <span key="a" className="text-ink">
        {customer.area || "—"}
      </span>,
      <span key="sp" className="text-ink">
        {customer.salesPerson?.name ?? "—"}
      </span>,
      <ConnectionStatusBadge key="st" status={customer.connStatus} />,
      <span key="d" className="text-xs text-muted">
        {formatDate(customer.joinDate)}
      </span>,
      canOpenCustomers ? (
        <Link
          key="act"
          href={`/customers/${customer.id}/edit`}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-signal-dark transition-colors hover:bg-signal-tint"
        >
          দেখুন
        </Link>
      ) : (
        <span key="act" />
      ),
    ],
  }));

  return (
    <PageShell>
      <PageHeader
        title="Search"
        description="নাম, মোবাইল নম্বর অথবা এলাকা দিয়ে Lead ও Customer খুঁজুন"
      />

      <div className="max-w-xl">
        <SearchBox initialQuery={query} />
      </div>

      {!query ? (
        <div className="rounded border border-line bg-card">
          <EmptyState>
            নাম, মোবাইল নম্বর অথবা এলাকা লিখুন — উপরে খুঁজুন বক্সে টাইপ করলে ফলাফল এখানে দেখা যাবে
          </EmptyState>
        </div>
      ) : !hasResults ? (
        <div className="rounded border border-line bg-card">
          <EmptyState>
            কোনো ফলাফল পাওয়া যায়নি — অন্য নাম, নম্বর বা এলাকা দিয়ে চেষ্টা করুন
            {someSectionSuppressed ? (
              <>
                <br />
                আপনার Role-এ Lead/Customer দেখার অনুমতি নেই বলে সেই অংশ এখানে দেখানো হচ্ছে না।
              </>
            ) : null}
          </EmptyState>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {someSectionSuppressed ? (
            <p className="text-xs text-muted">
              আপনার Role-এ শুধুমাত্র {canOpenLeads ? "Lead" : "Customer"} দেখার অনুমতি আছে —{" "}
              {canOpenLeads ? "Customer" : "Lead"} ফলাফল এখানে দেখানো হচ্ছে না।
            </p>
          ) : null}

          {leads.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink">Leads ({leads.length})</h2>
              <DataTable
                columns={RESULT_COLUMNS}
                rows={leadRows}
                minWidth="820px"
                emptyMessage="কোনো Lead পাওয়া যায়নি"
              />
            </section>
          ) : null}

          {customers.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink">Customers ({customers.length})</h2>
              <DataTable
                columns={RESULT_COLUMNS}
                rows={customerRows}
                minWidth="820px"
                emptyMessage="কোনো Customer পাওয়া যায়নি"
              />
            </section>
          ) : null}
        </div>
      )}
    </PageShell>
  );
}
