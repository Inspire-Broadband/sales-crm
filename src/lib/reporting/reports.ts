import { Prisma } from "@/generated/prisma/client";
import { ConnectionType, LeadStatus } from "@/generated/prisma/enums";
import { listLeadSourceNames } from "@/lib/admin/areas/queries";
import { CONNECTION_TYPE_LABELS, LEAD_STATUS_ORDER } from "@/lib/leads/constants";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { todayAsDateInputValue } from "@/lib/format";
import { computeSpMetricsRange, type SpMetricsForRange } from "@/lib/reporting/achievement";
import { prisma } from "@/lib/prisma";
import { getScopedWhere, type UserContext } from "@/lib/scope";
import { scopedSalesPersonWhere } from "@/lib/team/queries";

/**
 * Label used everywhere a Lead/Customer has `salesPersonId === null` — a
 * pivot table still needs *some* column to put that record's count in.
 * Matches the prototype's `'অনির্ধারিত'` fallback in `buildLeadVolume`/
 * `buildAreaVolume`/`buildConnTypeVolume` (`reference/inspire-broadband-crm.html`).
 */
const UNASSIGNED_LABEL = "অনির্ধারিত";
/** Sentinel column id paired with `UNASSIGNED_LABEL` — a real `SalesPerson.id` never collides with this. */
const UNASSIGNED_SP_ID = "__unassigned__";
/** Matches the prototype's `'এলাকা নেই'` fallback for a blank/missing Lead `area`. */
const NO_AREA_LABEL = "এলাকা নেই";

/**
 * Shared filter shape every report function in this module accepts.
 * `from`/`to` are inclusive `@db.Date` boundaries (UTC-midnight `Date`s,
 * same convention as `@/lib/reporting/achievement`); omitting both means
 * "no date filtering at all" — what the Dashboard needs (it reports over
 * every Lead ever entered, not a range) — while the Report page always
 * supplies a concrete range (defaulting to the "all-time" helper below
 * when the user hasn't picked one).
 */
export interface ReportFilters {
  from?: Date;
  to?: Date;
  salesPersonId?: string;
  /** A `LeadSource.name` string (was a fixed enum) — see `@/lib/leads/constants.ts`'s doc comment. */
  leadSource?: string;
}

// ---------------------------------------------------------------------------
// Scoping helpers
// ---------------------------------------------------------------------------

/**
 * Combines row-level scoping (`getScopedWhere`) with an optional
 * `salesPersonId` filter from the Report page's UI, without ever letting
 * the filter escape a linked Sales Agent's own scope.
 *
 * `getScopedWhere` already pins `salesPersonId` for a linked user; naively
 * spreading a UI-supplied filter *after* that object (`{...getScopedWhere(ctx),
 * ...filters}`) would let a tampered query string silently widen or
 * redirect the query to another salesperson's data. So whenever the caller
 * is already scoped, `filters.salesPersonId` is ignored entirely — the same
 * "scope wins" rule the prototype's `renderReport` uses
 * (`sp = scope ? scope : reportFilters.sp`).
 */
function scopedSalesPersonFilter(
  ctx: UserContext,
  filters: Pick<ReportFilters, "salesPersonId">,
): { salesPersonId?: string } {
  const scoped = getScopedWhere(ctx);
  if (scoped.salesPersonId) return scoped;
  return filters.salesPersonId ? { salesPersonId: filters.salesPersonId } : {};
}

/** `undefined` when neither bound is set (no date filter at all), otherwise a `gte`/`lte` fragment. */
function dateRangeFilter(filters: Pick<ReportFilters, "from" | "to">): Prisma.DateTimeFilter | undefined {
  if (!filters.from && !filters.to) return undefined;
  const range: Prisma.DateTimeFilter = {};
  if (filters.from) range.gte = filters.from;
  if (filters.to) range.lte = filters.to;
  return range;
}

function leadWhere(ctx: UserContext, filters: ReportFilters): Prisma.LeadWhereInput {
  const entryDate = dateRangeFilter(filters);
  return {
    ...scopedSalesPersonFilter(ctx, filters),
    ...(filters.leadSource ? { source: filters.leadSource } : {}),
    ...(entryDate ? { entryDate } : {}),
  };
}

function customerWhere(
  ctx: UserContext,
  filters: Pick<ReportFilters, "from" | "to" | "salesPersonId">,
): Prisma.CustomerWhereInput {
  const joinDate = dateRangeFilter(filters);
  return {
    ...scopedSalesPersonFilter(ctx, filters),
    ...(joinDate ? { joinDate } : {}),
  };
}

/**
 * `id -> name` for every `SalesPerson` in `ctx`'s scope. Reuses
 * `@/lib/team/queries`'s `scopedSalesPersonWhere` (id-based `SalesPerson`
 * row scoping) rather than reimplementing it — see that module's doc
 * comment for why `SalesPerson` scoping can't reuse `getScopedWhere`
 * (which filters by the `salesPersonId` *column*, the wrong field on a
 * table where the row itself *is* the salesperson).
 */
async function getSalesPersonNameMap(ctx: UserContext): Promise<Map<string, string>> {
  const people = await prisma.salesPerson.findMany({
    where: scopedSalesPersonWhere(ctx),
    select: { id: true, name: true },
  });
  return new Map(people.map((p) => [p.id, p.name]));
}

/** Scoped `SalesPerson` list, additionally narrowed to `filters.salesPersonId` if set. Never widens scope. */
async function scopedSalesPeopleForFilter(
  ctx: UserContext,
  filters: Pick<ReportFilters, "salesPersonId">,
): Promise<{ id: string; name: string }[]> {
  const people = await listScopedSalesPeople(ctx);
  return filters.salesPersonId ? people.filter((p) => p.id === filters.salesPersonId) : people;
}

// ---------------------------------------------------------------------------
// 1 & 2. KPIs + Status breakdown
// ---------------------------------------------------------------------------

export interface StatusBreakdownRow {
  status: LeadStatus;
  count: number;
  /** Sum of `value` for leads in this status — only meaningful for `WON` (feeds `LeadKpis.totalWonSale`). */
  valueSum: number;
}

export interface LeadKpis {
  totalLeads: number;
  won: number;
  lost: number;
  /** `NEW + CONTACTED + INTERESTED + NEGOTIATION`. */
  inProgress: number;
  totalWonSale: number;
  /**
   * Rounded percentage (0-100): `won / (won + lost)`, guarded to `0` (never
   * `NaN`/`Infinity`) when `won + lost === 0`.
   */
  winRate: number;
}

const IN_PROGRESS_STATUSES: LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.CONTACTED,
  LeadStatus.INTERESTED,
  LeadStatus.NEGOTIATION,
];

/**
 * Count (+ Won `value` sum) per `LeadStatus`, all 6 statuses always present
 * (`0`/`0` for one with no matching leads) — a single `groupBy` covers both
 * the Dashboard/Report "Status breakdown" panel and (via
 * `summarizeLeadKpis`, below) the 5 KPI cards, with no second query needed
 * for `totalWonSale`.
 */
export async function getStatusBreakdown(
  ctx: UserContext,
  filters: ReportFilters = {},
): Promise<StatusBreakdownRow[]> {
  const grouped = await prisma.lead.groupBy({
    by: ["status"],
    where: leadWhere(ctx, filters),
    _count: { _all: true },
    _sum: { value: true },
  });
  const byStatus = new Map(grouped.map((row) => [row.status, row]));

  return LEAD_STATUS_ORDER.map((status) => {
    const row = byStatus.get(status);
    return { status, count: row?._count._all ?? 0, valueSum: row?._sum.value ?? 0 };
  });
}

/**
 * Pure derivation of the 5 KPI numbers from an already-fetched status
 * breakdown — no I/O, so it's the piece unit tests exercise directly (see
 * `reports.test.ts`) and what item 11's "sum of the status-breakdown counts
 * equals total leads" internal-consistency check is really checking: both
 * `totalLeads` here and the breakdown's own counts are derived from the
 * exact same `StatusBreakdownRow[]`, so they can never disagree.
 */
export function summarizeLeadKpis(breakdown: StatusBreakdownRow[]): LeadKpis {
  const countOf = (status: LeadStatus) => breakdown.find((row) => row.status === status)?.count ?? 0;
  const won = countOf(LeadStatus.WON);
  const lost = countOf(LeadStatus.LOST);
  const totalLeads = breakdown.reduce((sum, row) => sum + row.count, 0);
  const inProgress = IN_PROGRESS_STATUSES.reduce((sum, status) => sum + countOf(status), 0);
  const totalWonSale = breakdown.find((row) => row.status === LeadStatus.WON)?.valueSum ?? 0;
  const winRate = won + lost > 0 ? Math.round((won / (won + lost)) * 100) : 0;

  return { totalLeads, won, lost, inProgress, totalWonSale, winRate };
}

/** `summarizeLeadKpis(await getStatusBreakdown(ctx, filters))` — convenience for a caller that only needs the KPIs. */
export async function getLeadKpis(ctx: UserContext, filters: ReportFilters = {}): Promise<LeadKpis> {
  return summarizeLeadKpis(await getStatusBreakdown(ctx, filters));
}

// ---------------------------------------------------------------------------
// Shared Sales-Person pivot shape (used by items 3, 4, 5)
// ---------------------------------------------------------------------------

export interface SpPivotColumn {
  /** Real `SalesPerson.id`, or `UNASSIGNED_SP_ID` for leads/customers with no salesperson. */
  id: string;
  name: string;
}

export interface SpPivotRow {
  key: string;
  label: string;
  total: number;
  countsBySpId: Record<string, number>;
}

export interface SpPivotResult {
  /** Sorted by total count descending (busiest salesperson first). */
  columns: SpPivotColumn[];
  rows: SpPivotRow[];
  grandTotal: number;
}

interface PivotEntry {
  spId: string | null;
  spName: string | null;
  rowKey: string;
  rowLabel: string;
  count: number;
}

/**
 * Aggregates flat `{spId, rowKey, count}` entries into `SpPivotResult`.
 * Deliberately keyed by `SalesPerson.id` (falling back to the
 * `UNASSIGNED_SP_ID` sentinel), not by name — unlike the prototype (which
 * has no id system and keys its `build*Volume` pivots by name), this
 * rebuild's `SalesPerson.name` has no uniqueness constraint, so keying by
 * name risks silently merging two different salespeople who happen to
 * share a name. Every count is counted exactly once (one `PivotEntry` per
 * already-aggregated DB row), matching the prototype's "no lead missed
 * or double-counted" guarantee its report panels advertise.
 */
function buildSpPivot(entries: PivotEntry[], sortRows: (rows: SpPivotRow[]) => SpPivotRow[]): SpPivotResult {
  const colNames = new Map<string, string>();
  const rowsByKey = new Map<string, { label: string; countsBySpId: Record<string, number>; total: number }>();
  let grandTotal = 0;

  for (const entry of entries) {
    const spId = entry.spId ?? UNASSIGNED_SP_ID;
    const spName = entry.spId ? (entry.spName ?? UNASSIGNED_LABEL) : UNASSIGNED_LABEL;
    colNames.set(spId, spName);

    let row = rowsByKey.get(entry.rowKey);
    if (!row) {
      row = { label: entry.rowLabel, countsBySpId: {}, total: 0 };
      rowsByKey.set(entry.rowKey, row);
    }
    row.countsBySpId[spId] = (row.countsBySpId[spId] ?? 0) + entry.count;
    row.total += entry.count;
    grandTotal += entry.count;
  }

  const spTotals = new Map<string, number>();
  for (const row of rowsByKey.values()) {
    for (const [spId, count] of Object.entries(row.countsBySpId)) {
      spTotals.set(spId, (spTotals.get(spId) ?? 0) + count);
    }
  }

  const columns: SpPivotColumn[] = [...colNames.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => (spTotals.get(b.id) ?? 0) - (spTotals.get(a.id) ?? 0));

  const rows: SpPivotRow[] = [...rowsByKey.entries()].map(([key, row]) => ({
    key,
    label: row.label,
    total: row.total,
    countsBySpId: row.countsBySpId,
  }));

  return { columns, rows: sortRows(rows), grandTotal };
}

// ---------------------------------------------------------------------------
// 3. Lead volume by SalesPerson x time-period (raw SQL date_trunc pivot)
// ---------------------------------------------------------------------------

export type VolumeGranularity = "day" | "month" | "year";

const VALID_GRANULARITIES: readonly VolumeGranularity[] = ["day", "month", "year"];

export interface LeadVolumeRow {
  period: Date;
  salesPersonId: string | null;
  salesPersonName: string | null;
  count: number;
}

/**
 * `date_trunc('day'|'month'|'year', "entryDate")`, grouped by period +
 * salesperson — Prisma's `groupBy` can't truncate a date, so this is the
 * one report in this module that needs `$queryRaw`. Every value that comes
 * from the caller (`granularity`, the scoped `salesPersonId`, `leadSource`,
 * and the date range) is passed through `Prisma.sql`'s tagged-template
 * interpolation, which binds each as a real query parameter — never
 * string-concatenated into the SQL text — so this is not susceptible to
 * SQL injection despite `granularity` ultimately coming from a URL query
 * param on the Report page. `date_trunc`'s first argument accepts any text
 * expression, including a bound parameter, so no `Prisma.raw`/string
 * interpolation is needed for it either. The `VALID_GRANULARITIES` check
 * below is an extra defensive belt (fail fast with a clear error instead
 * of a raw Postgres "invalid time_trunc units" message), not a
 * SQL-injection mitigation — the parameterization already provides that.
 *
 * Every `Lead` in scope has exactly one row contributing to exactly one
 * `(period, salesPersonId)` cell (`GROUP BY` over the whole scoped table,
 * no `JOIN` that could fan out rows), so summing every cell always equals
 * the scoped `Lead` count for the same filter — the same guarantee
 * `buildSpPivot` relies on and `reports.test.ts` checks.
 */
export async function getLeadVolumeRows(
  ctx: UserContext,
  granularity: VolumeGranularity,
  filters: ReportFilters = {},
): Promise<LeadVolumeRow[]> {
  if (!VALID_GRANULARITIES.includes(granularity)) {
    throw new Error(`Invalid volume granularity: ${granularity}`);
  }

  const scoped = scopedSalesPersonFilter(ctx, filters);
  const entryDate = dateRangeFilter(filters);

  const rows = await prisma.$queryRaw<
    { period: Date; salesPersonId: string | null; salesPersonName: string | null; count: number }[]
  >(Prisma.sql`
    SELECT
      date_trunc(${granularity}, l."entryDate") AS "period",
      l."salesPersonId" AS "salesPersonId",
      sp.name AS "salesPersonName",
      COUNT(*)::int AS "count"
    FROM "Lead" l
    LEFT JOIN "SalesPerson" sp ON sp.id = l."salesPersonId"
    WHERE 1=1
      ${scoped.salesPersonId ? Prisma.sql`AND l."salesPersonId" = ${scoped.salesPersonId}` : Prisma.empty}
      ${filters.leadSource ? Prisma.sql`AND l."source" = ${filters.leadSource}` : Prisma.empty}
      ${entryDate?.gte ? Prisma.sql`AND l."entryDate" >= ${entryDate.gte}` : Prisma.empty}
      ${entryDate?.lte ? Prisma.sql`AND l."entryDate" <= ${entryDate.lte}` : Prisma.empty}
    GROUP BY "period", l."salesPersonId", sp.name
    ORDER BY "period" ASC
  `);

  return rows;
}

function periodLabel(date: Date, granularity: VolumeGranularity): string {
  const iso = date.toISOString();
  if (granularity === "year") return iso.slice(0, 4);
  if (granularity === "month") return iso.slice(0, 7);
  return iso.slice(0, 10);
}

/** Pure pivot builder from already-fetched `LeadVolumeRow[]` — the piece `reports.test.ts` exercises without a database. */
export function buildLeadVolumePivot(rows: LeadVolumeRow[], granularity: VolumeGranularity): SpPivotResult {
  const entries: PivotEntry[] = rows.map((row) => {
    const label = periodLabel(row.period, granularity);
    return { spId: row.salesPersonId, spName: row.salesPersonName, rowKey: label, rowLabel: label, count: row.count };
  });
  // Most-recent period first, matching the prototype's `[...periodSet].sort().reverse()`.
  return buildSpPivot(entries, (rows) => [...rows].sort((a, b) => b.key.localeCompare(a.key)));
}

export async function getLeadVolumePivot(
  ctx: UserContext,
  granularity: VolumeGranularity,
  filters: ReportFilters = {},
): Promise<SpPivotResult> {
  const rows = await getLeadVolumeRows(ctx, granularity, filters);
  return buildLeadVolumePivot(rows, granularity);
}

// ---------------------------------------------------------------------------
// 4. SalesPerson x Area volume (leads)
// ---------------------------------------------------------------------------

export async function getAreaVolumePivot(ctx: UserContext, filters: ReportFilters = {}): Promise<SpPivotResult> {
  const [grouped, nameMap] = await Promise.all([
    prisma.lead.groupBy({
      by: ["salesPersonId", "area"],
      where: leadWhere(ctx, filters),
      _count: { _all: true },
    }),
    getSalesPersonNameMap(ctx),
  ]);

  const entries: PivotEntry[] = grouped.map((row) => {
    const area = row.area && row.area.trim() ? row.area.trim() : NO_AREA_LABEL;
    return {
      spId: row.salesPersonId,
      spName: row.salesPersonId ? (nameMap.get(row.salesPersonId) ?? null) : null,
      rowKey: area,
      rowLabel: area,
      count: row._count._all,
    };
  });

  // Busiest area first, matching the prototype's `buildAreaVolume`'s `areaTotal`-descending sort.
  return buildSpPivot(entries, (rows) => [...rows].sort((a, b) => b.total - a.total));
}

// ---------------------------------------------------------------------------
// 5. SalesPerson x Corporate/Home split — Leads (entryDate) and Customers (joinDate)
// ---------------------------------------------------------------------------

const CONN_TYPE_ORDER: ConnectionType[] = [ConnectionType.CORPORATE, ConnectionType.HOME];

function buildConnTypePivot(
  rows: { salesPersonId: string | null; connectionType: ConnectionType; count: number }[],
  nameMap: Map<string, string>,
): SpPivotResult {
  const entries: PivotEntry[] = rows.map((row) => ({
    spId: row.salesPersonId,
    spName: row.salesPersonId ? (nameMap.get(row.salesPersonId) ?? null) : null,
    rowKey: row.connectionType,
    rowLabel: CONNECTION_TYPE_LABELS[row.connectionType],
    count: row.count,
  }));

  return buildSpPivot(entries, (rows) =>
    [...rows].sort(
      (a, b) => CONN_TYPE_ORDER.indexOf(a.key as ConnectionType) - CONN_TYPE_ORDER.indexOf(b.key as ConnectionType),
    ),
  );
}

/** Leads' Corporate/Home split, filtered by `entryDate` (via `filters.from`/`to`) — a Lead field, not `joinDate`. */
export async function getLeadConnTypeVolumePivot(
  ctx: UserContext,
  filters: ReportFilters = {},
): Promise<SpPivotResult> {
  const [grouped, nameMap] = await Promise.all([
    prisma.lead.groupBy({
      by: ["salesPersonId", "connectionType"],
      where: leadWhere(ctx, filters),
      _count: { _all: true },
    }),
    getSalesPersonNameMap(ctx),
  ]);

  return buildConnTypePivot(
    grouped.map((row) => ({
      salesPersonId: row.salesPersonId,
      connectionType: row.connectionType,
      count: row._count._all,
    })),
    nameMap,
  );
}

/**
 * Customers' Corporate/Home split, filtered by `joinDate` (via
 * `filters.from`/`to`) — deliberately a *different* date field than the
 * Lead-based report above (`Customer` has no `entryDate` column; using the
 * same `filters.from`/`to` range against `joinDate` here, rather than
 * accidentally reapplying an `entryDate` filter, is exactly what
 * `customerWhere` (above) does).
 */
export async function getCustomerConnTypeVolumePivot(
  ctx: UserContext,
  filters: Pick<ReportFilters, "from" | "to" | "salesPersonId"> = {},
): Promise<SpPivotResult> {
  const [grouped, nameMap] = await Promise.all([
    prisma.customer.groupBy({
      by: ["salesPersonId", "connectionType"],
      where: customerWhere(ctx, filters),
      _count: { _all: true },
    }),
    getSalesPersonNameMap(ctx),
  ]);

  return buildConnTypePivot(
    grouped.map((row) => ({
      salesPersonId: row.salesPersonId,
      connectionType: row.connectionType,
      count: row._count._all,
    })),
    nameMap,
  );
}

// ---------------------------------------------------------------------------
// 6. Per-salesperson breakdown (reuses Task 8's computeSpMetricsRange)
// ---------------------------------------------------------------------------

export interface SalesPersonBreakdownRow extends SpMetricsForRange {
  salesPersonId: string;
  salesPersonName: string;
}

/**
 * Total leads/won/lost/target/achieved/achievement% per salesperson over
 * `[from, to]`. Delegates the target/achievement math entirely to
 * `@/lib/reporting/achievement`'s `computeSpMetricsRange` (Task 8) — this
 * function only resolves *which* salespeople to report on (scoped, plus an
 * optional `salesPersonId` filter that can only narrow, never widen, the
 * scope via `scopedSalesPeopleForFilter`) and fans the call out across
 * them.
 */
export async function getSalesPersonBreakdown(
  ctx: UserContext,
  from: Date,
  to: Date,
  filters: Pick<ReportFilters, "salesPersonId"> = {},
): Promise<SalesPersonBreakdownRow[]> {
  const people = await scopedSalesPeopleForFilter(ctx, filters);
  const metrics = await Promise.all(people.map((person) => computeSpMetricsRange(prisma, person.id, from, to)));

  return people.map((person, index) => ({
    salesPersonId: person.id,
    salesPersonName: person.name,
    ...metrics[index],
  }));
}

// ---------------------------------------------------------------------------
// 7. Per-lead-source breakdown
// ---------------------------------------------------------------------------

export interface LeadSourceBreakdownRow {
  source: string;
  totalLeads: number;
  won: number;
  lost: number;
  achieved: number;
}

/**
 * Leads/Won/Lost/Achieved per Lead source. `source` used to be a fixed
 * 8-member enum, so this pre-seeded a `Map` from that hardcoded list; now
 * that sources are admin-editable (`@/lib/leads/constants.ts`'s doc
 * comment), the row set is the UNION of (a) every currently-configured
 * `LeadSource` name (so a source with zero leads so far still shows a
 * zero-row, matching the old "all N always present" guarantee) and (b)
 * every DISTINCT source value actually present on a scoped Lead in this
 * filter — necessary because an admin can rename/delete a source (Product
 * decision: existing leads keep their original text, see
 * `deleteLeadSource`'s doc comment), and a report must never silently drop
 * a lead's historical data just because its source is no longer in the
 * active list. Configured sources sort first (in their configured order),
 * any source that's historical-only sorts after, alphabetically.
 */
export async function getLeadSourceBreakdown(
  ctx: UserContext,
  filters: ReportFilters = {},
): Promise<LeadSourceBreakdownRow[]> {
  const [grouped, configuredSources] = await Promise.all([
    prisma.lead.groupBy({
      by: ["source", "status"],
      where: leadWhere(ctx, filters),
      _count: { _all: true },
      _sum: { value: true },
    }),
    listLeadSourceNames(),
  ]);

  const allSources = new Set(configuredSources);
  for (const row of grouped) allSources.add(row.source);

  const orderedSources = [...allSources].sort((a, b) => {
    const indexA = configuredSources.indexOf(a);
    const indexB = configuredSources.indexOf(b);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b);
  });

  const bySource = new Map<string, LeadSourceBreakdownRow>(
    orderedSources.map((source) => [source, { source, totalLeads: 0, won: 0, lost: 0, achieved: 0 }]),
  );

  for (const row of grouped) {
    const entry = bySource.get(row.source)!; // every grouped row's source is in allSources by construction above
    entry.totalLeads += row._count._all;
    if (row.status === LeadStatus.WON) {
      entry.won += row._count._all;
      entry.achieved += row._sum.value ?? 0;
    } else if (row.status === LeadStatus.LOST) {
      entry.lost += row._count._all;
    }
  }

  return orderedSources.map((source) => bySource.get(source)!);
}

// ---------------------------------------------------------------------------
// 8. "All-time" range helper
// ---------------------------------------------------------------------------

export interface AllTimeRange {
  from: Date;
  to: Date;
}

/** UTC-midnight `Date` for *today* in the local (Bangladesh) calendar — mirrors `@/lib/reporting/achievement`'s UTC-date convention. */
function todayUtcMidnight(): Date {
  return new Date(`${todayAsDateInputValue()}T00:00:00.000Z`);
}

/**
 * `MIN(entryDate)` (scoped, and narrowed by `filters.salesPersonId` if
 * set) through today — the Report page's "সব সময়ের ডেটা" (all-time) quick
 * button. When the scope has no leads at all yet, `from` falls back to
 * today too (`from === to`), matching the prototype's
 * `dates.length ? dates[0] : todayStr()`.
 */
export async function getAllTimeRange(
  ctx: UserContext,
  filters: Pick<ReportFilters, "salesPersonId"> = {},
): Promise<AllTimeRange> {
  const to = todayUtcMidnight();
  const result = await prisma.lead.aggregate({
    where: scopedSalesPersonFilter(ctx, filters),
    _min: { entryDate: true },
  });
  return { from: result._min.entryDate ?? to, to };
}
