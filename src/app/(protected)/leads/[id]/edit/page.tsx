import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listAreaNames, listBoothLocationNames } from "@/lib/admin/areas/queries";
import { getScopedLeadById, listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { updateLead } from "../../actions";
import { LeadForm } from "../../lead-form";
import Link from "next/link";
import { PageHeader, PageShell } from "@/components/ui/layout";

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.LEADS, "view");

  const { id } = await params;
  const [lead, salesPeople, areas, boothLocations] = await Promise.all([
    getScopedLeadById(ctx, id),
    listScopedSalesPeople(ctx),
    listAreaNames(),
    listBoothLocationNames(),
  ]);

  // Not found, or found but outside ctx's scope — getScopedLeadById already
  // folds those two cases together (see src/lib/leads/queries.ts), so a
  // linked Sales Agent can't distinguish "doesn't exist" from "isn't mine".
  if (!lead) notFound();

  const updateLeadWithId = updateLead.bind(null, lead.id);

  return (
    <PageShell className="mx-auto w-full max-w-2xl">
      <PageHeader title="Lead সম্পাদনা করুন" />
      <LeadForm
        lead={lead}
        action={updateLeadWithId}
        salesPeople={salesPeople}
        areas={areas}
        boothLocations={boothLocations}
        submitLabel="আপডেট করুন"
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
