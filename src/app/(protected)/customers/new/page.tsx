import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { createCustomer } from "../actions";
import { CustomerForm } from "../customer-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

export default async function NewCustomerPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.CUSTOMERS, "view");

  const salesPeople = await listScopedSalesPeople(ctx);

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="নতুন Customer যোগ করুন" />
      <CustomerForm action={createCustomer} salesPeople={salesPeople} submitLabel="যোগ করুন" />
      <Link
        href="/customers"
        className="self-start text-xs font-semibold text-signal-dark hover:underline"
      >
        &larr; Customers-এ ফিরে যান
      </Link>
    </PageShell>
  );
}
