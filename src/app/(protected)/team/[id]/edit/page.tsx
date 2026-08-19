import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { todayAsDateInputValue } from "@/lib/format";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { canManageSalesPeople, getScopedSalesPersonById } from "@/lib/team/queries";
import { updateSalesPerson } from "../../actions";
import { SalesPersonForm } from "../../sales-person-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

/** `"YYYY-MM"` for the current local month — matches `../../page.tsx`'s default. */
function currentMonthValue(): string {
  return todayAsDateInputValue().slice(0, 7);
}

export default async function EditSalesPersonPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  // `write`, not `view`, for the same reason as the other five form pages
  // (Task 13 review). This is orthogonal to the `canManageSalesPeople`
  // scope check below: that one bounces a *linked* Sales Agent, this one
  // bounces any role whose TEAM permission is read-only — /team already
  // hides the entry-point link for both.
  requirePermissionOrRedirect(ctx, Feature.TEAM, "write");

  // Editing (own record or otherwise) is Admin/Manager-only — see
  // updateSalesPerson's doc comment (`../../actions.ts`) and
  // canManageSalesPeople's (`@/lib/team/queries.ts`). A linked Sales Agent
  // landing here (e.g. by typing the URL directly, since /team no longer
  // renders an "Edit" link for them) is bounced back rather than shown a
  // form whose submit would just be rejected server-side anyway — same
  // pattern as `../../new/page.tsx`'s guard for create.
  if (!canManageSalesPeople(ctx)) redirect("/team");

  const { id } = await params;
  const salesPerson = await getScopedSalesPersonById(ctx, id);

  // Not found, or found but outside ctx's scope — getScopedSalesPersonById
  // already folds those two cases together (see src/lib/team/queries.ts),
  // so a linked Sales Agent can't distinguish "doesn't exist" from "isn't
  // mine" (same behavior as getScopedLeadById/getScopedCustomerById).
  if (!salesPerson) notFound();

  const month = currentMonthValue();
  const existingTarget = salesPerson.targets.find((t) => t.month === month);
  const updateSalesPersonWithId = updateSalesPerson.bind(null, salesPerson.id);

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="Sales person সম্পাদনা করুন" />
      <SalesPersonForm
        salesPerson={salesPerson}
        action={updateSalesPersonWithId}
        defaultTargetMonth={month}
        existingTargetAmount={existingTarget?.targetAmount}
        targetHistory={salesPerson.targets}
        submitLabel="আপডেট করুন"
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
