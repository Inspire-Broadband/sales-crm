import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { LEAD_STATUS_BADGE_CLASSES, LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { formatDate, todayAsDateInputValue, toDateInputValue } from "@/lib/format";
import { isCalledOn, splitTodayBanner } from "@/lib/followups/banner";
import { listScopedFollowUps, type ScopedFollowUpRow } from "@/lib/followups/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { CallDoneButton } from "./call-done-button";
import { RescheduleButton } from "./reschedule-dialog";

/**
 * "Time left" badge — server-side analog of the prototype's `followTag()`
 * (`reference/inspire-broadband-crm.html`, ~line 1477).
 */
function followTagClasses(dl: number): string {
  if (dl < 0) return "bg-coral-tint text-coral";
  if (dl <= 2) return "bg-amber-tint text-ink-soft";
  return "bg-signal-tint text-signal-dark";
}

function followTagLabel(dl: number): string {
  if (dl < 0) return `${Math.abs(dl)} দিন overdue`;
  if (dl === 0) return "আজকে";
  if (dl <= 2) return `${dl} দিনের মধ্যে`;
  return `${dl} দিন বাকি`;
}

function historyLabel(row: ScopedFollowUpRow): string {
  return row.followUpHistory.length > 1 ? `${row.followUpHistory.length}× reschedule` : "প্রথম বার";
}

export default async function FollowUpsPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.FOLLOWUP, "view");

  const today = todayAsDateInputValue();
  // Full list of every open (non-Won/non-Lost) follow-up in ctx's scope,
  // sorted most-overdue first — see listScopedFollowUps's doc comment for
  // why this is NOT filtered down to "due today or overdue only". The
  // banner below only ever adds a summary on top of `rows`; it never
  // narrows what the table renders.
  const rows = await listScopedFollowUps(ctx, today);
  const { dueToday, pendingToday, calledToday } = splitTodayBanner(rows, today);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Follow-ups</h1>
        <p className="text-sm text-muted">
          যেসব Lead-এর follow-up বাকি আছে, সবচেয়ে জরুরিগুলো আগে দেখানো হচ্ছে
        </p>
      </div>

      {dueToday.length > 0 ? (
        <>
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded border border-line bg-card p-4">
              <div className="text-xs uppercase tracking-wide text-muted">আজকের মোট কল</div>
              <div className="mt-1 text-2xl font-semibold text-ink">{dueToday.length}</div>
              <div className="mt-1 text-xs text-muted">{today} তারিখে follow-up দেওয়া আছে</div>
            </div>
            <div className="rounded border border-line bg-card p-4">
              <div className="text-xs uppercase tracking-wide text-muted">বাকি আছে</div>
              <div className="mt-1 text-2xl font-semibold text-coral">{pendingToday.length}</div>
              <div className="mt-1 text-xs text-muted">এখনো কল করা হয়নি</div>
            </div>
            <div className="rounded border border-line bg-card p-4">
              <div className="text-xs uppercase tracking-wide text-muted">কল সম্পন্ন</div>
              <div className="mt-1 text-2xl font-semibold text-green">{calledToday.length}</div>
              <div className="mt-1 text-xs text-muted">আজকে কল করা হয়েছে</div>
            </div>
          </div>

          {pendingToday.length === 0 ? (
            <div className="rounded border border-green bg-green-tint px-4 py-3 text-sm font-medium text-green">
              🎉 আজকের ({today}) সব {dueToday.length}টি Follow-up কল সম্পন্ন হয়েছে — দারুণ কাজ!
            </div>
          ) : (
            <div className="rounded border border-amber bg-amber-tint px-4 py-3 text-sm text-ink-soft">
              🔔 আজকে ({today}) Follow-up করতে হবে —{" "}
              <span className="font-semibold">
                {pendingToday
                  .map(
                    (l) =>
                      `${l.name} (${l.phone}${l.salesPerson ? `, ${l.salesPerson.name}` : ""})`,
                  )
                  .join("   •   ")}
              </span>
              {calledToday.length > 0 ? (
                <>
                  {"   •   "}✅ ইতিমধ্যে করা হয়েছে: {calledToday.map((l) => l.name).join(", ")}
                </>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      <div className="overflow-x-auto rounded border border-line bg-card">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">
            কোনো pending follow-up নেই — সব লিডের follow-up করা হয়ে গেছে
          </p>
        ) : (
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Sales person</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Added date</th>
                <th className="px-4 py-3 font-medium">Follow-up date</th>
                <th className="px-4 py-3 font-medium">Time left</th>
                <th className="px-4 py-3 font-medium">History</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                // Whether THIS row's calledOn is today — independent of
                // its daysLeft, matching the prototype's per-row
                // `isDoneToday` (used for the call button's styling on
                // every row, not just ones due today).
                const isDoneToday = isCalledOn(row.calledOn, today);
                return (
                  <tr key={row.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 font-medium text-ink">{row.name}</td>
                    <td className="px-4 py-3 text-ink">{row.phone}</td>
                    <td className="px-4 py-3 text-ink">{row.salesPerson?.name ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${LEAD_STATUS_BADGE_CLASSES[row.status]}`}
                      >
                        {LEAD_STATUS_LABELS[row.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{formatDate(row.entryDate)}</td>
                    <td className="px-4 py-3 text-ink">{formatDate(row.followUpDate)}</td>
                    <td className="px-4 py-3">
                      {row.daysLeft === 0 && isDoneToday ? (
                        <span className="inline-flex items-center rounded-full bg-green-tint px-2.5 py-1 text-xs font-semibold text-green">
                          ✓ আজকে কল হয়েছে
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${followTagClasses(row.daysLeft)}`}
                        >
                          {followTagLabel(row.daysLeft)}
                        </span>
                      )}
                    </td>
                    <td
                      className="px-4 py-3 text-xs text-muted"
                      title={row.followUpHistory
                        .map(
                          (h) =>
                            `${toDateInputValue(h.date)} (entry: ${toDateInputValue(h.setOn)}${h.note ? `, ${h.note}` : ""})`,
                        )
                        .join("\n")}
                    >
                      {historyLabel(row)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <CallDoneButton id={row.id} isDoneToday={isDoneToday} />
                        <RescheduleButton
                          leadId={row.id}
                          leadName={row.name}
                          currentFollowUpDate={row.followUpDate as Date}
                          history={row.followUpHistory}
                        />
                      </div>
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
