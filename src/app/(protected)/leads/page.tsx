import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature, type LeadStatus } from "@/generated/prisma/enums";
import {
  LEAD_STATUS_BADGE_CLASSES,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
} from "@/lib/leads/constants";
import { countScopedLeadsByStatus, listScopedLeads } from "@/lib/leads/queries";
import { formatDate, formatMoney } from "@/lib/format";
import { requirePermissionOrRedirect } from "@/lib/permissions";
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

  const { status: statusParam } = await searchParams;
  const status: LeadStatus | "all" = statusParam && isLeadStatus(statusParam) ? statusParam : "all";

  const [leads, counts] = await Promise.all([
    listScopedLeads(ctx, status),
    countScopedLeadsByStatus(ctx),
  ]);

  const totalCount = LEAD_STATUS_ORDER.reduce((sum, s) => sum + counts[s], 0);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Leads</h1>
          <p className="text-sm text-muted">নতুন lead যোগ করুন, status আপডেট করুন</p>
        </div>
        <Link
          href="/leads/new"
          className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark"
        >
          + নতুন Lead
        </Link>
      </div>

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

      <div className="overflow-x-auto rounded border border-line bg-card">
        {leads.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">
            {status === "all"
              ? "এখনও কোনো Lead নেই"
              : `"${LEAD_STATUS_LABELS[status]}" status-এ কোনো Lead নেই`}
          </p>
        ) : (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Area / Package</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Sales person</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Follow-up</th>
                <th className="px-4 py-3 font-medium">Added date</th>
                <th className="px-4 py-3 font-medium">Value</th>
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
                  <td className="px-4 py-3">
                    <div className="text-ink">{lead.area || "—"}</div>
                    <div className="text-xs text-muted">{lead.package || ""}</div>
                  </td>
                  <td className="px-4 py-3 text-ink">{lead.source}</td>
                  <td className="px-4 py-3 text-ink">{lead.salesPerson?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${LEAD_STATUS_BADGE_CLASSES[lead.status]}`}
                    >
                      {LEAD_STATUS_LABELS[lead.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink">{formatDate(lead.followUpDate)}</td>
                  <td className="px-4 py-3 text-xs text-muted">{formatDate(lead.entryDate)}</td>
                  <td className="px-4 py-3 text-ink">{formatMoney(lead.value)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/leads/${lead.id}/edit`}
                        className="text-xs font-semibold text-signal hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteLeadButton id={lead.id} name={lead.name} />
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
