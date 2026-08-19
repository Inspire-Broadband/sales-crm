import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { PageHeader, PageShell } from "@/components/ui/layout";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getStatusBreakdown, summarizeLeadKpis } from "@/lib/reporting/reports";
import { getCurrentUserContext } from "@/lib/scope";
import { KpiCards } from "../_components/kpi-cards";
import { StatusBreakdownPanel } from "../_components/status-breakdown-panel";

/**
 * Task 11 item 9: the 5 KPI cards + status-breakdown panel, gated on
 * `Feature.DASHBOARD` view. Unlike the Report page, the Dashboard is
 * deliberately unfiltered by date — it reports over every Lead ever
 * entered in `ctx`'s scope, matching the prototype's `renderDashboard`
 * (`reference/inspire-broadband-crm.html`), which reads `scopedLeads()`
 * directly with no date-range filter of its own.
 */
export default async function DashboardPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.DASHBOARD, "view");

  const breakdown = await getStatusBreakdown(ctx);
  const kpis = summarizeLeadKpis(breakdown);

  return (
    <PageShell>
      <PageHeader
        title="Dashboard"
        description="আজকের সেলস অবস্থা এক নজরে — সব হিসাব Leads থেকে অটো আপডেট হয়"
      />
      <KpiCards kpis={kpis} />
      <StatusBreakdownPanel breakdown={breakdown} />
    </PageShell>
  );
}
