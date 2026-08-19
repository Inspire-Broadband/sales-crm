import { LeadStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { todayAsDateInputValue } from "@/lib/format";
import { getScopedWhere, type UserContext } from "@/lib/scope";
import { daysLeft } from "./days-left";

const OPEN_STATUSES = [LeadStatus.WON, LeadStatus.LOST] as const;

/**
 * Every scoped, still-open Lead that has a `followUpDate` set, each with a
 * computed `daysLeft`, sorted ascending (most-overdue/most-negative first)
 * — server-side analog of the prototype's `renderFollowUp()`
 * (`reference/inspire-broadband-crm.html`, ~line 1391):
 *
 * ```js
 * const rows = scopedLeads()
 *   .filter(l => l.followUp && !['Won','Lost'].includes(l.status))
 *   .map(l => ({ ...l, dl: daysLeft(l.followUp) }))
 *   .sort((a,b) => a.dl - b.dl);
 * ```
 *
 * **This is deliberately every open follow-up, not just today's/overdue
 * ones.** A common simplification mistake here is to filter down to
 * "due today or overdue" — don't: the prototype shows the *entire* list
 * (a lead 12 days out is still a row, just near the bottom), and only
 * highlights today's subset separately via a banner
 * (`splitTodayBanner`, `./banner.ts`) rendered on top of this same full
 * list, not instead of it.
 */
export async function listScopedFollowUps(
  ctx: UserContext,
  today: string = todayAsDateInputValue(),
) {
  const leads = await prisma.lead.findMany({
    where: {
      ...getScopedWhere(ctx),
      followUpDate: { not: null },
      status: { notIn: [...OPEN_STATUSES] },
    },
    include: {
      salesPerson: { select: { name: true } },
      followUpHistory: { orderBy: { date: "asc" } },
    },
  });

  return leads
    .map((lead) => ({
      ...lead,
      // Non-null by the `followUpDate: { not: null }` filter above, but
      // Prisma's generated type is still `Date | null` for the column —
      // narrowed here rather than widening daysLeft's own signature.
      daysLeft: daysLeft(lead.followUpDate as Date, today),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export type ScopedFollowUpRow = Awaited<ReturnType<typeof listScopedFollowUps>>[number];

/**
 * Count of scoped, still-open follow-ups whose `followUpDate` is exactly
 * `today` — the number shown on the sidebar's Follow-ups nav badge (Task
 * 13), matching the prototype's `renderSidebar()` `dueToday` count.
 *
 * A dedicated `count` rather than `listScopedFollowUps(...).length`
 * because the sidebar renders on *every* protected page: this must not
 * drag the full follow-up list (with its `followUpHistory` include) into
 * every request just to display one integer.
 *
 * `followUpDate` is stored as UTC midnight for the chosen calendar day
 * (every write path parses `"YYYY-MM-DD"` as `T00:00:00.000Z`), so an
 * exact-day match is a half-open `[today, tomorrow)` range.
 */
export async function countScopedFollowUpsDueToday(
  ctx: UserContext,
  today: string = todayAsDateInputValue(),
): Promise<number> {
  const start = new Date(`${today}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  return prisma.lead.count({
    where: {
      ...getScopedWhere(ctx),
      status: { notIn: [...OPEN_STATUSES] },
      followUpDate: { gte: start, lt: end },
    },
  });
}
