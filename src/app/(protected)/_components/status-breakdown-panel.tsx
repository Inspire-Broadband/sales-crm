import { LEAD_STATUS_DOT_CLASSES, LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import type { StatusBreakdownRow } from "@/lib/reporting/reports";

/**
 * "Status breakdown" panel shared by the Dashboard and Report pages (Task
 * 11 items 9/10) — port of the prototype's status-row bar-chart block in
 * `renderDashboard`/`renderReport` (`reference/inspire-broadband-crm.html`).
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
    <div className="rounded border border-line bg-card p-4">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description ? <p className="mb-3 mt-1 text-xs text-muted">{description}</p> : null}
      <div className="mt-3 flex flex-col gap-2">
        {breakdown.map((row) => (
          <div key={row.status} className="flex items-center gap-3 text-sm">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${LEAD_STATUS_DOT_CLASSES[row.status]}`}
            />
            <span className="w-24 shrink-0 text-ink">{LEAD_STATUS_LABELS[row.status]}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
              <span
                className={`block h-full rounded-full ${LEAD_STATUS_DOT_CLASSES[row.status]}`}
                style={{ width: `${(row.count / maxCount) * 100}%` }}
              />
            </span>
            <span className="w-10 shrink-0 text-right font-medium text-ink">{row.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
