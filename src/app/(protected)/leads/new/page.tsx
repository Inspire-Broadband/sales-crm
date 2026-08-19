import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listAreaNames, listBoothLocationNames } from "@/lib/admin/areas/queries";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { createLead } from "../actions";
import { LeadForm } from "../lead-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

export default async function NewLeadPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.LEADS, "view");

  const [salesPeople, areas, boothLocations] = await Promise.all([
    listScopedSalesPeople(ctx),
    listAreaNames(),
    listBoothLocationNames(),
  ]);

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="নতুন Lead যোগ করুন" />
      <LeadForm
        action={createLead}
        salesPeople={salesPeople}
        areas={areas}
        boothLocations={boothLocations}
        submitLabel="যোগ করুন"
      />
      <Link
        href="/leads"
        className="self-start text-xs font-semibold text-signal-dark hover:underline"
      >
        &larr; Leads-এ ফিরে যান
      </Link>
    </PageShell>
  );
}
