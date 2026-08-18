import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { todayAsDateInputValue } from "@/lib/format";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { canManageSalesPeople } from "@/lib/team/queries";
import { createSalesPerson } from "../actions";
import { SalesPersonForm } from "../sales-person-form";

/** `"YYYY-MM"` for the current local month — matches `page.tsx`'s default (same rationale as `todayAsDateInputValue`, see `src/lib/format.ts`). */
function currentMonthValue(): string {
  return todayAsDateInputValue().slice(0, 7);
}

export default async function NewSalesPersonPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.TEAM, "view");

  // Creating a new roster entry is Admin/Manager only (see actions.ts's
  // createSalesPerson doc comment) — a linked Sales Agent landing on this
  // route (e.g. by typing the URL directly, since the "নতুন Sales person"
  // link is already hidden for them on /team) is bounced back rather than
  // shown a form whose submit would just be rejected server-side anyway.
  if (!canManageSalesPeople(ctx)) redirect("/team");

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">নতুন Sales person যোগ করুন</h1>
      <SalesPersonForm
        action={createSalesPerson}
        defaultTargetMonth={currentMonthValue()}
        submitLabel="যোগ করুন"
      />
    </div>
  );
}
