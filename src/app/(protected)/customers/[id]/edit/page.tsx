import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listPackageNames } from "@/lib/admin/areas/queries";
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
  // `write`, not `view` (Task 13 review): this page is a form whose only
  // purpose is to submit. Gating it on `view` rendered a fully enabled form
  // for a user whose role can read but not write — the server action then
  // rejected the submit, after they had filled the whole thing in. That is
  // the "enabled-but-server-blocked" affordance this task exists to remove,
  // and it matches how `../team/new/page.tsx` already redirects a user who
  // cannot manage the roster. The list pages hide the entry-point button for
  // these users; this closes the typed-URL path to the same form.
  requirePermissionOrRedirect(ctx, Feature.CUSTOMERS, "write");

  const { id } = await params;
  const [customer, salesPeople, packages] = await Promise.all([
    getScopedCustomerById(ctx, id),
    listScopedSalesPeople(ctx),
    listPackageNames(),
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
        packages={packages}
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
