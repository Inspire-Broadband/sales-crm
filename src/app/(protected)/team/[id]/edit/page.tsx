import { notFound, redirect } from "next/navigation";
import { todayAsDateInputValue } from "@/lib/format";
import { getCurrentUserContext } from "@/lib/scope";
import { getScopedSalesPersonById } from "@/lib/team/queries";
import { updateSalesPerson } from "../../actions";
import { SalesPersonForm } from "../../sales-person-form";

/** `"YYYY-MM"` for the current local month — matches `../../page.tsx`'s default. */
function currentMonthValue(): string {
  return todayAsDateInputValue().slice(0, 7);
}

export default async function EditSalesPersonPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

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
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">Sales person সম্পাদনা করুন</h1>
      <SalesPersonForm
        salesPerson={salesPerson}
        action={updateSalesPersonWithId}
        defaultTargetMonth={month}
        existingTargetAmount={existingTarget?.targetAmount}
        targetHistory={salesPerson.targets}
        submitLabel="আপডেট করুন"
      />
    </div>
  );
}
