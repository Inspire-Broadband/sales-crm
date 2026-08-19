import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { todayAsDateInputValue } from "@/lib/format";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { canManageSalesPeople } from "@/lib/team/queries";
import { createSalesPerson } from "../actions";
import { SalesPersonForm } from "../sales-person-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

/** `"YYYY-MM"` for the current local month — matches `page.tsx`'s default (same rationale as `todayAsDateInputValue`, see `src/lib/format.ts`). */
function currentMonthValue(): string {
  return todayAsDateInputValue().slice(0, 7);
}

export default async function NewSalesPersonPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  // `write`, not `view`, for the same reason as the other five form pages
  // (Task 13 review). This is orthogonal to the `canManageSalesPeople`
  // scope check below: that one bounces a *linked* Sales Agent, this one
  // bounces any role whose TEAM permission is read-only — /team already
  // hides the entry-point link for both.
  requirePermissionOrRedirect(ctx, Feature.TEAM, "write");

  // Creating a new roster entry is Admin/Manager only (see actions.ts's
  // createSalesPerson doc comment) — a linked Sales Agent landing on this
  // route (e.g. by typing the URL directly, since the "নতুন Sales person"
  // link is already hidden for them on /team) is bounced back rather than
  // shown a form whose submit would just be rejected server-side anyway.
  if (!canManageSalesPeople(ctx)) redirect("/team");

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="নতুন Sales person যোগ করুন" />
      <SalesPersonForm
        action={createSalesPerson}
        defaultTargetMonth={currentMonthValue()}
        submitLabel="যোগ করুন"
      />
      <Link
        href="/team"
        className="self-start text-xs font-semibold text-signal-dark hover:underline"
      >
        &larr; Sales team-এ ফিরে যান
      </Link>
    </PageShell>
  );
}
