import { redirect } from "next/navigation";
import { ConnectionType, Feature, type LeadSource } from "@/generated/prisma/enums";
import { formatMoney } from "@/lib/format";
import { LEAD_SOURCE_LABELS, LEAD_SOURCE_ORDER } from "@/lib/leads/constants";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import {
  getAllTimeRange,
  getAreaVolumePivot,
  getCustomerConnTypeVolumePivot,
  getLeadConnTypeVolumePivot,
  getLeadSourceBreakdown,
  getLeadVolumePivot,
  getSalesPersonBreakdown,
  getStatusBreakdown,
  summarizeLeadKpis,
  type ReportFilters as ReportQueryFilters,
  type VolumeGranularity,
} from "@/lib/reporting/reports";
import { getCurrentUserContext } from "@/lib/scope";
import { KpiCards } from "../_components/kpi-cards";
import { SpPivotTable } from "../_components/sp-pivot-table";
import { StatusBreakdownPanel } from "../_components/status-breakdown-panel";
import { ReportFilters } from "./report-filters";
import { VolumeGranularityTabs } from "./volume-granularity-tabs";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_GRANULARITIES: VolumeGranularity[] = ["day", "month", "year"];

/** `"YYYY-MM-DD"` query param -> UTC-midnight `Date`, or `undefined` if missing/malformed. */
function parseDateParam(value: string | undefined): Date | undefined {
  if (!value || !DATE_REGEX.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function toDateParam(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isLeadSource(value: string): value is LeadSource {
  return (LEAD_SOURCE_ORDER as string[]).includes(value);
}

/**
 * Task 11 item 10: filter controls (SalesPerson / Lead source / From-To
 * date / "all-time" quick button) plus every breakdown panel from item 1-8
 * of `@/lib/reporting/reports`, gated on `Feature.REPORT` view. Mirrors the
 * prototype's `renderReport` (`reference/inspire-broadband-crm.html`), but
 * — unlike the prototype, which shows an empty "pick From and To" prompt
 * until both dates are chosen — defaults an unset range to the "all-time"
 * helper (item 8) so the report always shows *something* on first load
 * rather than an empty state.
 */
export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    sp?: string;
    source?: string;
    from?: string;
    to?: string;
    gran?: string;
  }>;
}) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.REPORT, "view");

  const params = await searchParams;

  const salesPeople = await listScopedSalesPeople(ctx);

  const allTime = await getAllTimeRange(ctx);
  const from = parseDateParam(params.from) ?? allTime.from;
  const to = parseDateParam(params.to) ?? allTime.to;
  const granularity: VolumeGranularity = VALID_GRANULARITIES.includes(
    params.gran as VolumeGranularity,
  )
    ? (params.gran as VolumeGranularity)
    : "month";

  // A linked Sales Agent is already pinned to their own data by every
  // report function's own scoping (`scopedSalesPersonFilter` in
  // reports.ts ignores this filter entirely once `ctx` is scoped) — this
  // is only "the SalesPerson the *unlinked* Admin/Manager picked", never a
  // way for a scoped user to widen their own view.
  const salesPersonId = params.sp && params.sp !== "all" ? params.sp : undefined;
  const leadSource = params.source && isLeadSource(params.source) ? params.source : undefined;

  const filters: ReportQueryFilters = { from, to, salesPersonId, leadSource };

  const [
    breakdown,
    leadVolumePivot,
    areaPivot,
    leadConnPivot,
    customerConnPivot,
    spBreakdown,
    sourceBreakdown,
    spBreakdownScopeBreakdown,
  ] = await Promise.all([
    getStatusBreakdown(ctx, filters),
    getLeadVolumePivot(ctx, granularity, filters),
    getAreaVolumePivot(ctx, filters),
    getLeadConnTypeVolumePivot(ctx, filters),
    getCustomerConnTypeVolumePivot(ctx, { salesPersonId, from, to }),
    getSalesPersonBreakdown(ctx, from, to, { salesPersonId }),
    getLeadSourceBreakdown(ctx, filters),
    // Same from/to/salesPersonId scope as getSalesPersonBreakdown/
    // computeSpMetricsRange, but deliberately WITHOUT `leadSource` — this
    // is what lets the reconciliation below compare like-for-like instead
    // of a source-filtered KPI against a source-blind breakdown.
    getStatusBreakdown(ctx, { from, to, salesPersonId }),
  ]);

  const kpis = summarizeLeadKpis(breakdown);

  // The per-salesperson breakdown panel (below) is built entirely from
  // Task 8's `computeSpMetricsRange`, which only ever takes
  // (salesPersonId, from, to) — it has no `leadSource` parameter and no
  // notion of an unassigned (`salesPersonId === null`) lead, unlike every
  // other panel on this page. Rather than reimplementing that function
  // (explicitly out of scope — see reports.ts's doc comment on
  // `getSalesPersonBreakdown`), this reconciles the two here at the
  // display layer: `spBreakdownScopeTotal` is "how many leads exist in
  // this same from/to/salesPersonId scope, ignoring Lead source" — the
  // exact universe `computeSpMetricsRange` draws from — so subtracting the
  // sum of the breakdown's own per-salesperson totals isolates exactly the
  // unassigned-lead count, with no risk of the Lead-source filter making
  // the two sides not comparable.
  const spBreakdownScopeTotal = summarizeLeadKpis(spBreakdownScopeBreakdown).totalLeads;
  const spBreakdownAssignedTotal = spBreakdown.reduce((sum, row) => sum + row.totalLeads, 0);
  const spBreakdownUnassignedCount = Math.max(0, spBreakdownScopeTotal - spBreakdownAssignedTotal);

  const filterValues = {
    sp: salesPersonId ?? "all",
    source: leadSource ?? "all",
    from: toDateParam(from),
    to: toDateParam(to),
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Report</h1>
        <p className="text-sm text-muted">
          Date range ও Sales person অনুযায়ী পারফরম্যান্স রিপোর্ট
        </p>
      </div>

      <ReportFilters
        values={filterValues}
        salesPersonOptions={ctx.linkedSalesPersonId ? null : salesPeople}
        scopedName={ctx.linkedSalesPersonId ? (salesPeople[0]?.name ?? null) : null}
        sourceOptions={LEAD_SOURCE_ORDER.map((source) => ({
          value: source,
          label: LEAD_SOURCE_LABELS[source],
        }))}
        allTimeFrom={toDateParam(allTime.from)}
        allTimeTo={toDateParam(allTime.to)}
      />

      <KpiCards kpis={kpis} />

      <StatusBreakdownPanel
        breakdown={breakdown}
        title="Status অনুযায়ী breakdown"
        description="লিড এখন কোন স্টেজে আছে তার বিস্তারিত হিসাব — Contacted মানে যোগাযোগ হয়েছে কিন্তু deal এখনো হয়নি, Won মানে deal সম্পন্ন হয়ে Customer হয়ে গেছে"
      />

      <div className="rounded border border-line bg-card p-4">
        <h3 className="text-sm font-semibold text-ink">
          Sales Person Lead Volume — দৈনিক / মাসিক / বাৎসরিক
        </h3>
        <p className="mb-3 mt-1 text-xs text-muted">
          প্রতিটা Sales person কবে কতগুলো Lead তৈরি করেছে (entry date অনুযায়ী) — কোনো Lead বাদ যায়
          না, দুইবারও গোনা হয় না
        </p>
        <VolumeGranularityTabs current={granularity} />
        <SpPivotTable
          pivot={leadVolumePivot}
          rowHeader={granularity === "day" ? "তারিখ" : granularity === "month" ? "মাস" : "বছর"}
          totalLeadsForFilter={kpis.totalLeads}
        />
      </div>

      <div className="rounded border border-line bg-card p-4">
        <h3 className="text-sm font-semibold text-ink">
          Sales Person x Area — সর্বমোট Lead রিপোর্ট
        </h3>
        <p className="mb-3 mt-1 text-xs text-muted">
          প্রতিটা Sales person কোন এলাকায় কতগুলো Lead তৈরি করেছে (বর্তমান filter অনুযায়ী)
        </p>
        <SpPivotTable pivot={areaPivot} rowHeader="এলাকা" totalLeadsForFilter={kpis.totalLeads} />
      </div>

      <div className="rounded border border-line bg-card p-4">
        <h3 className="text-sm font-semibold text-ink">
          Sales Person x Corporate/Home — Lead রিপোর্ট
        </h3>
        <p className="mb-3 mt-1 text-xs text-muted">
          প্রতিটা Sales person Corporate না Home — কোন ধরনের লিড কতগুলো এনেছে (বর্তমান filter
          অনুযায়ী)
        </p>
        <SpPivotTable
          pivot={leadConnPivot}
          rowHeader="Connection type"
          totalLeadsForFilter={kpis.totalLeads}
        />
      </div>

      <div className="rounded border border-line bg-card p-4">
        <h3 className="text-sm font-semibold text-ink">
          সর্বমোট Corporate ও Home Customer রিপোর্ট
        </h3>
        <p className="mb-3 mt-1 text-xs text-muted">
          এই filter অনুযায়ী (Join date ভিত্তিক) স্থায়ী Customer-দের Corporate/Home বিভাজন, প্রতি
          Sales person অনুযায়ী
        </p>
        {customerConnPivot.grandTotal > 0 ? (
          <div className="mb-4 grid grid-cols-3 gap-4">
            <div className="rounded border border-line bg-paper p-3">
              <div className="text-xs text-muted">সর্বমোট Customer</div>
              <div className="text-xl font-semibold text-ink">{customerConnPivot.grandTotal}</div>
            </div>
            <div className="rounded border border-line bg-paper p-3">
              <div className="text-xs text-muted">Corporate Customer</div>
              <div className="text-xl font-semibold text-signal-dark">
                {customerConnPivot.rows.find((r) => r.key === ConnectionType.CORPORATE)?.total ?? 0}
              </div>
            </div>
            <div className="rounded border border-line bg-paper p-3">
              <div className="text-xs text-muted">Home Customer</div>
              <div className="text-xl font-semibold text-amber">
                {customerConnPivot.rows.find((r) => r.key === ConnectionType.HOME)?.total ?? 0}
              </div>
            </div>
          </div>
        ) : null}
        <SpPivotTable pivot={customerConnPivot} rowHeader="Connection type" />
      </div>

      <div className="rounded border border-line bg-card p-4">
        <h3 className="text-sm font-semibold text-ink">Sales person অনুযায়ী breakdown</h3>
        {spBreakdown.length === 0 && spBreakdownUnassignedCount === 0 ? (
          <p className="py-5 text-center text-sm text-muted">এই filter-এ কোনো data নেই</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="mt-3 w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                  <th className="px-3 py-2 font-medium">Sales person</th>
                  <th className="px-3 py-2 font-medium">Total leads</th>
                  <th className="px-3 py-2 font-medium">Won</th>
                  <th className="px-3 py-2 font-medium">Lost</th>
                  <th className="px-3 py-2 font-medium">Target (Tk)</th>
                  <th className="px-3 py-2 font-medium">Achieved (Tk)</th>
                  <th className="px-3 py-2 font-medium">Target Achievement</th>
                </tr>
              </thead>
              <tbody>
                {spBreakdown.map((row) => (
                  <tr key={row.salesPersonId} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-medium text-ink">{row.salesPersonName}</td>
                    <td className="px-3 py-2 text-ink">{row.totalLeads}</td>
                    <td className="px-3 py-2 text-ink">{row.won}</td>
                    <td className="px-3 py-2 text-ink">{row.lost}</td>
                    <td className="px-3 py-2 text-ink">
                      {row.target ? formatMoney(row.target) : "—"}
                    </td>
                    <td className="px-3 py-2 text-ink">{formatMoney(row.achieved)}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`font-semibold ${
                          row.achievementPct >= 100
                            ? "text-green"
                            : row.achievementPct >= 50
                              ? "text-ink"
                              : "text-coral"
                        }`}
                      >
                        {row.achievementPct}%
                      </span>
                    </td>
                  </tr>
                ))}
                {spBreakdownUnassignedCount > 0 ? (
                  <tr className="border-b border-line last:border-0 italic text-muted">
                    <td className="px-3 py-2">অনির্ধারিত (কোনো Sales person নেই)</td>
                    <td className="px-3 py-2">{spBreakdownUnassignedCount}</td>
                    <td className="px-3 py-2">—</td>
                    <td className="px-3 py-2">—</td>
                    <td className="px-3 py-2">—</td>
                    <td className="px-3 py-2">—</td>
                    <td className="px-3 py-2">—</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">
          নোট: এই টেবিল সবসময় সম্পূর্ণ Date range-এর হিসাব দেখায় — উপরের Lead source filter এই
          টেবিলে প্রযোজ্য নয় (Target Achievement Lead source অনুযায়ী ভাগ করা যায় না)। কোনো Sales
          person ছাড়া (Unassigned) Lead এই টেবিলে আলাদা সারিতে দেখানো হয়, তাই এই টেবিলের Sales
          person সারিগুলোর সর্বমোট উপরের Total leads KPI-এর চেয়ে কম হতে পারে।
        </p>
      </div>

      <div className="rounded border border-line bg-card p-4">
        <h3 className="text-sm font-semibold text-ink">Lead source অনুযায়ী breakdown</h3>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2 font-medium">Lead source</th>
                <th className="px-3 py-2 font-medium">Total leads</th>
                <th className="px-3 py-2 font-medium">Won</th>
                <th className="px-3 py-2 font-medium">Lost</th>
                <th className="px-3 py-2 font-medium">Achieved (Tk)</th>
              </tr>
            </thead>
            <tbody>
              {sourceBreakdown.map((row) => (
                <tr key={row.source} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 font-medium text-ink">
                    {LEAD_SOURCE_LABELS[row.source]}
                  </td>
                  <td className="px-3 py-2 text-ink">{row.totalLeads}</td>
                  <td className="px-3 py-2 text-ink">{row.won}</td>
                  <td className="px-3 py-2 text-ink">{row.lost}</td>
                  <td className="px-3 py-2 text-ink">{formatMoney(row.achieved)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
