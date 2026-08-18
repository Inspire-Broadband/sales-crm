import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { computeSpMetrics } from "@/lib/reporting/achievement";
import { formatMoney, todayAsDateInputValue } from "@/lib/format";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/scope";
import { canManageSalesPeople, listScopedSalesPeople } from "@/lib/team/queries";
import { MONTH_REGEX } from "@/lib/validation/sales-person";
import { DeleteSalesPersonButton } from "./delete-sales-person-button";
import { MonthFilter } from "./month-filter";

/** `"YYYY-MM"` for the current local month — matches `todayAsDateInputValue`'s local-calendar rationale (see `src/lib/format.ts`). */
function currentMonthValue(): string {
  return todayAsDateInputValue().slice(0, 7);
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
  // active.
  const canManageRoster = canManageSalesPeople(ctx);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Sales team</h1>
          <p className="text-sm text-muted">
            নির্বাচিত মাসের টার্গেট ও পারফরম্যান্স — বাকি সব হিসাব Leads থেকে অটো আসবে
          </p>
        </div>
        <div className="flex items-center gap-3">
          <MonthFilter month={month} />
          {canManageRoster ? (
            <Link
              href="/team/new"
              className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark"
            >
              + নতুন Sales person
            </Link>
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto rounded border border-line bg-card">
        {salesPeople.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">এখনও কোনো Sales person যোগ হয়নি</p>
        ) : (
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Target ({month})</th>
                <th className="px-4 py-3 font-medium">Total leads</th>
                <th className="px-4 py-3 font-medium">Won</th>
                <th className="px-4 py-3 font-medium">Lost</th>
                <th className="px-4 py-3 font-medium">Achieved</th>
                <th className="px-4 py-3 font-medium">Achievement</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {salesPeople.map((sp, index) => {
                const m = metrics[index];
                return (
                  <tr key={sp.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{sp.name}</div>
                      <div className="text-xs text-muted">{sp.phone || "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-ink">{formatMoney(m.target)}</td>
                    <td className="px-4 py-3 text-ink">{m.totalLeads}</td>
                    <td className="px-4 py-3 text-ink">{m.won}</td>
                    <td className="px-4 py-3 text-ink">{m.lost}</td>
                    <td className="px-4 py-3 text-ink">{formatMoney(m.achieved)}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-ink">{m.achievementPct}%</span>
                    </td>
                    <td className="px-4 py-3">
                      {canManageRoster ? (
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/team/${sp.id}/edit`}
                            className="text-xs font-semibold text-signal hover:underline"
                          >
                            Edit
                          </Link>
                          <DeleteSalesPersonButton id={sp.id} name={sp.name} />
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
