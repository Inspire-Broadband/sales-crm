import { EmptyState } from "@/components/ui/layout";
import type { SpPivotResult } from "@/lib/reporting/reports";

/**
 * Generic SalesPerson x <row dimension> pivot table — shared rendering for
 * Task 11's "Lead volume by time-period" (item 3), "SalesPerson x Area"
 * (item 4), and "SalesPerson x Corporate/Home" (item 5) report panels, all
 * of which produce the same `SpPivotResult` shape. Mirrors the prototype's
 * `buildLeadVolume`/`buildAreaVolume`/`buildConnTypeVolume` table markup
 * (`reference/inspire-broadband-crm.html`'s `renderReport`), including the
 * "যাচাই" (verification) footnote comparing this table's grand total
 * against the page's own Total leads KPI.
 */
export function SpPivotTable({
  pivot,
  rowHeader,
  totalLeadsForFilter,
}: {
  pivot: SpPivotResult;
  rowHeader: string;
  /** When given, renders a footnote comparing `pivot.grandTotal` against it — the item 3/4's "no lead missed or double-counted" self-check. */
  totalLeadsForFilter?: number;
}) {
  if (pivot.rows.length === 0) {
    return <EmptyState className="py-8">এই filter-এ কোনো data নেই</EmptyState>;
  }

  return (
    <div>
      <div className="overflow-x-auto rounded border border-line">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-[#F7F5EE] text-xs font-semibold uppercase tracking-[0.03em] text-muted">
              <th className="px-3 py-2 font-medium">{rowHeader}</th>
              {pivot.columns.map((col) => (
                <th key={col.id} className="px-3 py-2 font-medium">
                  {col.name}
                </th>
              ))}
              <th className="px-3 py-2 font-medium">সর্বমোট</th>
            </tr>
          </thead>
          <tbody>
            {pivot.rows.map((row) => (
              <tr key={row.key} className="border-b border-line last:border-0">
                <td className="px-3 py-2 font-medium text-ink">{row.label}</td>
                {pivot.columns.map((col) => (
                  <td key={col.id} className="px-3 py-2 text-ink">
                    {row.countsBySpId[col.id] ?? 0}
                  </td>
                ))}
                <td className="px-3 py-2 font-semibold text-ink">{row.total}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line bg-[#FBFAF5]">
              <td className="px-3 py-2 font-semibold text-ink">সর্বমোট</td>
              {pivot.columns.map((col) => (
                <td key={col.id} className="px-3 py-2 font-semibold text-ink">
                  {pivot.rows.reduce((sum, row) => sum + (row.countsBySpId[col.id] ?? 0), 0)}
                </td>
              ))}
              <td className="px-3 py-2 font-semibold text-ink">{pivot.grandTotal}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {totalLeadsForFilter !== undefined ? (
        <p className="mt-2 text-xs text-muted">
          যাচাই: এই টেবিলের সর্বমোট ({pivot.grandTotal}) = উপরের Total leads ({totalLeadsForFilter})
          — মিলে গেলে বুঝবেন কোনো Lead বাদ পড়েনি বা দুইবার গোনা হয়নি।
        </p>
      ) : null}
    </div>
  );
}
