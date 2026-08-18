import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { createCustomer } from "../actions";
import { CustomerForm } from "../customer-form";

export default async function NewCustomerPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.CUSTOMERS, "view");

  const salesPeople = await listScopedSalesPeople(ctx);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">নতুন Customer যোগ করুন</h1>
      <CustomerForm action={createCustomer} salesPeople={salesPeople} submitLabel="যোগ করুন" />
    </div>
  );
}
