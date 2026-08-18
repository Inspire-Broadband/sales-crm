import { formatMoney } from "@/lib/format";
import type { LeadKpis } from "@/lib/reporting/reports";

/**
 * The 5 KPI cards shared by the Dashboard and Report pages (Task 11 items
 * 9/10) — direct port of the prototype's `.kpi-grid` block in
 * `renderDashboard`/`renderReport` (`reference/inspire-broadband-crm.html`).
 * A private (`_`-prefixed) route-group file, not a page itself — Next.js
 * excludes it from routing.
 */
export function KpiCards({ kpis }: { kpis: LeadKpis }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      <div className="rounded border border-line bg-card p-4">
        <div className="text-xs font-medium text-muted">Total leads</div>
        <div className="mt-1 text-2xl font-semibold text-ink">{kpis.totalLeads}</div>
      </div>
      <div className="rounded border border-line bg-card p-4">
        <div className="text-xs font-medium text-muted">Won</div>
        <div className="mt-1 text-2xl font-semibold text-green">{kpis.won}</div>
      </div>
      <div className="rounded border border-line bg-card p-4">
        <div className="text-xs font-medium text-muted">Lost</div>
        <div className="mt-1 text-2xl font-semibold text-coral">{kpis.lost}</div>
      </div>
      <div className="rounded border border-line bg-card p-4">
        <div className="text-xs font-medium text-muted">In progress</div>
        <div className="mt-1 text-2xl font-semibold text-ink">{kpis.inProgress}</div>
      </div>
      <div className="rounded border border-line bg-card p-4">
        <div className="text-xs font-medium text-muted">Total won sale</div>
        <div className="mt-1 text-2xl font-semibold text-ink">{formatMoney(kpis.totalWonSale)}</div>
        <div className="text-xs text-muted">Win rate {kpis.winRate}%</div>
      </div>
    </div>
  );
}
