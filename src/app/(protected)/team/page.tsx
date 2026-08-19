import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, type DataTableRow } from "@/components/ui/data-table";
import { PlusIcon } from "@/components/ui/icons";
import { PageHeader, PageShell } from "@/components/ui/layout";
import { computeSpMetrics } from "@/lib/reporting/achievement";
import { formatMoney, todayAsDateInputValue } from "@/lib/format";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/scope";
import {
  canManageSalesPeople,
  listScopedSalesPeople,
  salesPersonIdsWithLinkedUsers,
} from "@/lib/team/queries";
import { MONTH_REGEX } from "@/lib/validation/sales-person";
import { DeleteSalesPersonButton } from "./delete-sales-person-button";
import { MonthFilter } from "./month-filter";

/** `"YYYY-MM"` for the current local month — matches `todayAsDateInputValue`'s local-calendar rationale (see `src/lib/format.ts`). */
function currentMonthValue(): string {
  return todayAsDateInputValue().slice(0, 7);
}

/** Achievement colour: on/over target, roughly halfway, or behind. */
function achievementClass(pct: number): string {
  if (pct >= 100) return "text-green";
  if (pct >= 50) return "text-ink";
  return "text-coral";
}

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.TEAM, "view");

  const { month: monthParam } = await searchParams;
  const month = monthParam && MONTH_REGEX.test(monthParam) ? monthParam : currentMonthValue();

  const salesPeople = await listScopedSalesPeople(ctx);
  const metrics = await Promise.all(
    salesPeople.map((sp) => computeSpMetrics(prisma, sp.id, month)),
  );

  // Unlinked users (Admin/Manager) manage the roster; a linked Sales Agent
  // sees only their own row, strictly read-only — no edit, no target
  // entry, no delete (see actions.ts's scoping comments and
  // canManageSalesPeople's doc comment in @/lib/team/queries.ts). Mirrors
  // the prototype's renderTeam() hiding add-sp/edit-sp/delete-sp behind
  // the exact same `${scope ? '' : ...}` conditional whenever a scope is
  // active. Task 13 additionally requires the role's own TEAM write/delete
  // permissions, so a Manager whose role had `write` revoked stops being
  // offered the controls too.
  const managesRoster = canManageSalesPeople(ctx);
  const canWrite = managesRoster && hasPermission(ctx, Feature.TEAM, "write");
  const canDelete = managesRoster && hasPermission(ctx, Feature.TEAM, "delete");
  const linkedSalesPersonIds = canDelete ? await salesPersonIdsWithLinkedUsers() : new Set<string>();

  const columns = [
    { id: "name", header: "Name" },
    { id: "target", header: `Target (${month})`, align: "right" as const },
    { id: "totalLeads", header: "Total leads", align: "right" as const },
    { id: "won", header: "Won", align: "right" as const },
    { id: "lost", header: "Lost", align: "right" as const },
    { id: "achieved", header: "Achieved", align: "right" as const },
    { id: "achievement", header: "Achievement", align: "right" as const },
    ...(canWrite || canDelete
      ? [{ id: "actions", header: "", sortable: false, align: "right" as const }]
      : []),
  ];

  const rows: DataTableRow[] = salesPeople.map((sp, index) => {
    const m = metrics[index];
    return {
      id: sp.id,
      searchText: [sp.name, sp.phone].filter(Boolean).join(" "),
      sortValues: [
        sp.name,
        m.target,
        m.totalLeads,
        m.won,
        m.lost,
        m.achieved,
        m.achievementPct,
        "",
      ],
      cells: [
        <div key="n">
          <div className="font-semibold text-ink">{sp.name}</div>
          <div className="text-xs text-muted">{sp.phone || "—"}</div>
        </div>,
        <span key="t" className="text-ink">
          {formatMoney(m.target)}
        </span>,
        <span key="tl" className="text-ink">
          {m.totalLeads}
        </span>,
        <span key="w" className="text-ink">
          {m.won}
        </span>,
        <span key="l" className="text-ink">
          {m.lost}
        </span>,
        <span key="a" className="font-display font-semibold text-ink">
          {formatMoney(m.achieved)}
        </span>,
        <span key="pct" className={`font-display font-bold ${achievementClass(m.achievementPct)}`}>
          {m.achievementPct}%
        </span>,
        ...(canWrite || canDelete
          ? [
              <div key="act" className="flex items-center justify-end gap-1">
                {canWrite ? (
                  <Link
                    href={`/team/${sp.id}/edit`}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-signal-dark transition-colors hover:bg-signal-tint"
                  >
                    Edit
                  </Link>
                ) : null}
                {canDelete ? (
                  <DeleteSalesPersonButton
                    id={sp.id}
                    name={sp.name}
                    hasLinkedUser={linkedSalesPersonIds.has(sp.id)}
                  />
                ) : null}
              </div>,
            ]
          : []),
      ],
    };
  });

  return (
    <PageShell>
      <PageHeader
        title="Sales team"
        description="নির্বাচিত মাসের টার্গেট ও পারফরম্যান্স — বাকি সব হিসাব Leads থেকে অটো আসবে"
        actions={
          <>
            <MonthFilter month={month} />
            {canWrite ? (
              <ButtonLink href="/team/new" variant="primary">
                <PlusIcon />
                নতুন Sales person
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <DataTable
        columns={columns}
        rows={rows}
        minWidth="880px"
        emptyMessage="এখনও কোনো Sales person যোগ হয়নি"
      />
    </PageShell>
  );
}
