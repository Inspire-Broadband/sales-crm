import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { DataTable, type DataTableRow } from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { Callout, PageHeader, PageShell } from "@/components/ui/layout";
import { LeadStatusBadge } from "@/components/ui/status-badge";
import { formatDate, todayAsDateInputValue, toDateInputValue } from "@/lib/format";
import { isCalledOn, isFollowUpHandled, splitTodayBanner } from "@/lib/followups/banner";
import { listScopedFollowUps, type ScopedFollowUpRow } from "@/lib/followups/queries";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { CallButton } from "./call-button";

/**
 * "Time left" badge — server-side analog of the prototype's `followTag()`
 * (`reference/inspire-broadband-crm.html`, ~line 1477), mapped onto the
 * shared `Badge` tones instead of its own one-off colour classes.
 */
function followTagTone(dl: number): BadgeTone {
  if (dl < 0) return "coral";
  if (dl <= 2) return "amber";
  return "signal";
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

  // Confirming a call (via the reschedule form) writes to the Lead, so the
  // Call button is hidden without FOLLOWUP write rather than left to fail
  // on submit.
  const canWrite = hasPermission(ctx, Feature.FOLLOWUP, "write");

  const today = todayAsDateInputValue();
  // Full list of every open (non-Won/non-Lost) follow-up in ctx's scope,
  // sorted most-overdue first — see listScopedFollowUps's doc comment for
  // why this is NOT filtered down to "due today or overdue only". The
  // banner below only ever adds a summary on top of `rows`; it never
  // narrows what the table renders.
  const rows = await listScopedFollowUps(ctx, today);
  const { dueToday, pendingToday, calledToday } = splitTodayBanner(rows, today);

  const columns = [
    { id: "name", header: "Customer" },
    { id: "phone", header: "Phone" },
    { id: "salesPerson", header: "Sales person" },
    { id: "status", header: "Status" },
    { id: "entryDate", header: "Added date" },
    { id: "followUpDate", header: "Follow-up date" },
    { id: "timeLeft", header: "Time left" },
    { id: "history", header: "History" },
    ...(canWrite ? [{ id: "actions", header: "", sortable: false, align: "right" as const }] : []),
  ];

  const tableRows: DataTableRow[] = rows.map((row) => {
    // Whether THIS row's calledOn is today — independent of its daysLeft.
    // Only drives the "Time left" column's today-specific badge below; the
    // Call button's own green state uses the broader isFollowUpHandled
    // (handled until the follow-up date arrives, not just for today).
    const isDoneToday = isCalledOn(row.calledOn, today);
    return {
      id: row.id,
      searchText: [row.name, row.phone, row.salesPerson?.name].filter(Boolean).join(" "),
      sortValues: [
        row.name,
        row.phone,
        row.salesPerson?.name ?? "",
        row.status,
        toDateInputValue(row.entryDate),
        toDateInputValue(row.followUpDate),
        row.daysLeft,
        row.followUpHistory.length,
        "",
      ],
      cells: [
        <span key="n" className="font-semibold text-ink">
          {row.name}
        </span>,
        <span key="p" className="text-ink">
          {row.phone}
        </span>,
        <span key="sp" className="text-ink">
          {row.salesPerson?.name ?? "—"}
        </span>,
        <LeadStatusBadge key="st" status={row.status} />,
        <span key="e" className="text-xs text-muted">
          {formatDate(row.entryDate)}
        </span>,
        <span key="f" className="text-ink">
          {formatDate(row.followUpDate)}
        </span>,
        row.daysLeft === 0 && isDoneToday ? (
          <Badge key="tl" tone="green" dot>
            আজকে কল হয়েছে
          </Badge>
        ) : (
          <Badge key="tl" tone={followTagTone(row.daysLeft)} dot>
            {followTagLabel(row.daysLeft)}
          </Badge>
        ),
        <span
          key="h"
          className="text-xs text-muted"
          title={row.followUpHistory
            .map(
              (h) =>
                `${toDateInputValue(h.date)} (entry: ${toDateInputValue(h.setOn)}${h.note ? `, ${h.note}` : ""})`,
            )
            .join("\n")}
        >
          {historyLabel(row)}
        </span>,
        ...(canWrite
          ? [
              <div key="act" className="flex items-center justify-end gap-1.5">
                <CallButton
                  leadId={row.id}
                  leadName={row.name}
                  phone={row.phone}
                  currentFollowUpDate={row.followUpDate as Date}
                  currentStatus={row.status}
                  history={row.followUpHistory}
                  handled={isFollowUpHandled(row.calledOn, row.daysLeft)}
                />
              </div>,
            ]
          : []),
      ],
    };
  });

  return (
    <PageShell>
      <PageHeader
        title="Follow-ups"
        description="যেসব Lead-এর follow-up বাকি আছে, সবচেয়ে জরুরিগুলো আগে দেখানো হচ্ছে"
      />

      {dueToday.length > 0 ? (
        <>
          <div className="grid gap-3.5 md:grid-cols-3">
            <KpiCard
              accent="ink"
              label="আজকের মোট কল"
              value={dueToday.length}
              sub={`${today} তারিখে follow-up দেওয়া আছে`}
            />
            <KpiCard
              accent="coral"
              label="বাকি আছে"
              value={pendingToday.length}
              sub="এখনো কল করা হয়নি"
            />
            <KpiCard
              accent="green"
              label="কল সম্পন্ন"
              value={calledToday.length}
              sub="আজকে কল করা হয়েছে"
            />
          </div>

          {pendingToday.length === 0 ? (
            <Callout tone="success" role="status">
              <span className="font-semibold">
                🎉 আজকের ({today}) সব {dueToday.length}টি Follow-up কল সম্পন্ন হয়েছে — দারুণ কাজ!
              </span>
            </Callout>
          ) : (
            <Callout tone="warning" role="status">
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
            </Callout>
          )}
        </>
      ) : null}

      <DataTable
        columns={columns}
        rows={tableRows}
        minWidth="1040px"
        filterPlaceholder="নাম বা নম্বর দিয়ে ফিল্টার"
        emptyMessage="কোনো pending follow-up নেই — সব লিডের follow-up করা হয়ে গেছে"
      />
    </PageShell>
  );
}
