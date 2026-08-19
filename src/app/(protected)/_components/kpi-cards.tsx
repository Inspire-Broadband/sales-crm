import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { formatMoney } from "@/lib/format";
import type { LeadKpis } from "@/lib/reporting/reports";

/**
 * The 5 KPI cards shared by the Dashboard and Report pages (Task 11 items
 * 9/10) — the prototype's `.kpi-grid` block in
 * `renderDashboard`/`renderReport` (`reference/inspire-broadband-crm.html`),
 * now composed from the shared `KpiCard` primitive rather than five copies
 * of the same div. A private (`_`-prefixed) route-group file, not a page
 * itself — Next.js excludes it from routing.
 */
export function KpiCards({ kpis }: { kpis: LeadKpis }) {
  return (
    <KpiGrid>
      <KpiCard label="Total leads" value={kpis.totalLeads} />
      <KpiCard label="Won" value={kpis.won} accent="green" />
      <KpiCard label="Lost" value={kpis.lost} accent="coral" />
      <KpiCard label="In progress" value={kpis.inProgress} />
      <KpiCard
        label="Total won sale"
        value={formatMoney(kpis.totalWonSale)}
        sub={`Win rate ${kpis.winRate}%`}
      />
    </KpiGrid>
  );
}
