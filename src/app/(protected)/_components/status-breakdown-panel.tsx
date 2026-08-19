import { TONE_FILL_CLASSES } from "@/components/ui/badge";
import { Panel } from "@/components/ui/layout";
import { LEAD_STATUS_TONES } from "@/components/ui/status-badge";
import { LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import type { StatusBreakdownRow } from "@/lib/reporting/reports";

/**
 * "Status breakdown" panel shared by the Dashboard and Report pages (Task
 * 11 items 9/10) — port of the prototype's status-row bar-chart block in
 * `renderDashboard`/`renderReport` (`reference/inspire-broadband-crm.html`).
 *
 * The bar/dot colours come from `LEAD_STATUS_TONES`, the same mapping the
 * status badges use, so a status is one colour everywhere in the app —
 * previously this panel had its own `LEAD_STATUS_DOT_CLASSES` map that
 * could (and did) drift from the badge palette.
 */
export function StatusBreakdownPanel({
  breakdown,
  title = "Status breakdown",
  description,
}: {
  breakdown: StatusBreakdownRow[];
  title?: string;
  description?: string;
}) {
  const maxCount = Math.max(1, ...breakdown.map((row) => row.count));

  return (
    <Panel title={title} description={description}>
      <div className="flex flex-col gap-2.5">
        {breakdown.map((row) => {
          const fill = TONE_FILL_CLASSES[LEAD_STATUS_TONES[row.status]];
          return (
            <div key={row.status} className="flex items-center gap-2.5 text-sm">
              <span className={`size-2 shrink-0 rounded-full ${fill}`} />
              <span className="w-24 shrink-0 text-ink-soft">{LEAD_STATUS_LABELS[row.status]}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F0EEE3]">
                <span
                  className={`block h-full rounded-full ${fill}`}
                  style={{ width: `${(row.count / maxCount) * 100}%` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right font-semibold text-ink">{row.count}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
