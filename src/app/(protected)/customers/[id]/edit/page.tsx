import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { getScopedCustomerById } from "@/lib/customers/queries";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { updateCustomer } from "../../actions";
import { CustomerForm } from "../../customer-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.CUSTOMERS, "view");

  const { id } = await params;
  const [customer, salesPeople] = await Promise.all([
    getScopedCustomerById(ctx, id),
    listScopedSalesPeople(ctx),
  ]);

  // Not found, or found but outside ctx's scope — getScopedCustomerById
  // already folds those two cases together (see
  // src/lib/customers/queries.ts), so a linked Sales Agent can't
  // distinguish "doesn't exist" from "isn't mine".
  if (!customer) notFound();

  const updateCustomerWithId = updateCustomer.bind(null, customer.id);

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="Customer সম্পাদনা করুন" />
      <CustomerForm
        customer={customer}
        action={updateCustomerWithId}
        salesPeople={salesPeople}
        submitLabel="আপডেট করুন"
      />
      <Link
        href="/customers"
        className="self-start text-xs font-semibold text-signal-dark hover:underline"
      >
        &larr; Customers-এ ফিরে যান
      </Link>
    </PageShell>
  );
}
