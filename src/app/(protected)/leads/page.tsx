import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature, type LeadStatus } from "@/generated/prisma/enums";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, type DataTableRow } from "@/components/ui/data-table";
import { PageHeader, PageShell } from "@/components/ui/layout";
import { PlusIcon } from "@/components/ui/icons";
import { LeadStatusBadge } from "@/components/ui/status-badge";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, LEAD_STATUS_ORDER } from "@/lib/leads/constants";
import { countScopedLeadsByStatus, listScopedLeads } from "@/lib/leads/queries";
import { formatDate, formatMoney, toDateInputValue } from "@/lib/format";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { DeleteLeadButton } from "./delete-lead-button";
import { StatusFilter } from "./status-filter";

function isLeadStatus(value: string): value is LeadStatus {
  return (LEAD_STATUS_ORDER as string[]).includes(value);
}

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.LEADS, "view");

  // Task 10's review flagged that write/delete affordances rendered
  // regardless of permission and only failed once submitted. The page owns
  // that decision because only it has the UserContext.
  const canWrite = hasPermission(ctx, Feature.LEADS, "write");
  const canDelete = hasPermission(ctx, Feature.LEADS, "delete");

  const { status: statusParam } = await searchParams;
  const status: LeadStatus | "all" = statusParam && isLeadStatus(statusParam) ? statusParam : "all";

  const [leads, counts] = await Promise.all([
    listScopedLeads(ctx, status),
    countScopedLeadsByStatus(ctx),
  ]);

  const totalCount = LEAD_STATUS_ORDER.reduce((sum, s) => sum + counts[s], 0);

  const columns = [
    { id: "customer", header: "Customer" },
    { id: "area", header: "Area / Package" },
    { id: "source", header: "Source" },
    { id: "salesPerson", header: "Sales person" },
    { id: "status", header: "Status" },
    { id: "followUp", header: "Follow-up" },
    { id: "entryDate", header: "Added date" },
    { id: "value", header: "Value", align: "right" as const },
    ...(canWrite || canDelete
      ? [{ id: "actions", header: "", sortable: false, align: "right" as const }]
      : []),
  ];

  const rows: DataTableRow[] = leads.map((lead) => ({
    id: lead.id,
    searchText: [lead.name, lead.phone, lead.area, lead.package, lead.salesPerson?.name]
      .filter(Boolean)
      .join(" "),
    sortValues: [
      lead.name,
      lead.area ?? "",
      LEAD_SOURCE_LABELS[lead.source],
      lead.salesPerson?.name ?? "",
      // Sort by pipeline order, not alphabetically — "New, Contacted,
      // Interested, ..." is the meaningful ordering for a status column.
      LEAD_STATUS_ORDER.indexOf(lead.status),
      toDateInputValue(lead.followUpDate),
      toDateInputValue(lead.entryDate),
      lead.value,
      "",
    ],
    cells: [
      <div key="c">
        <div className="font-semibold text-ink">{lead.name}</div>
        <div className="text-xs text-muted">{lead.phone}</div>
      </div>,
      <div key="a">
        <div className="text-ink">{lead.area || "—"}</div>
        <div className="text-xs text-muted">{lead.package || ""}</div>
      </div>,
      <span key="s" className="text-ink">
        {LEAD_SOURCE_LABELS[lead.source]}
      </span>,
      <span key="sp" className="text-ink">
        {lead.salesPerson?.name ?? "—"}
      </span>,
      <LeadStatusBadge key="st" status={lead.status} />,
      <span key="f" className="text-ink">
        {formatDate(lead.followUpDate)}
      </span>,
      <span key="e" className="text-xs text-muted">
        {formatDate(lead.entryDate)}
      </span>,
      <span key="v" className="font-display font-semibold text-ink">
        {formatMoney(lead.value)}
      </span>,
      ...(canWrite || canDelete
        ? [
            <div key="act" className="flex items-center justify-end gap-1">
              {canWrite ? (
                <Link
                  href={`/leads/${lead.id}/edit`}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-signal-dark transition-colors hover:bg-signal-tint"
                >
                  Edit
                </Link>
              ) : null}
              {canDelete ? <DeleteLeadButton id={lead.id} name={lead.name} /> : null}
            </div>,
          ]
        : []),
    ],
  }));

  return (
    <PageShell>
      <PageHeader
        title="Leads"
        description="নতুন lead যোগ করুন, status আপডেট করুন"
        actions={
          canWrite ? (
            <ButtonLink href="/leads/new" variant="primary">
              <PlusIcon />
              নতুন Lead
            </ButtonLink>
          ) : null
        }
      />

      <StatusFilter
        status={status}
        options={[
          { value: "all", label: `সব Status (${totalCount})` },
          ...LEAD_STATUS_ORDER.map((s) => ({
            value: s,
            label: `${LEAD_STATUS_LABELS[s]} (${counts[s]})`,
          })),
        ]}
      />

      <DataTable
        columns={columns}
        rows={rows}
        minWidth="960px"
        filterPlaceholder="নাম, নম্বর বা এলাকা দিয়ে ফিল্টার"
        emptyMessage={
          status === "all"
            ? "এখনও কোনো Lead নেই"
            : `"${LEAD_STATUS_LABELS[status]}" status-এ কোনো Lead নেই`
        }
      />
    </PageShell>
  );
}
