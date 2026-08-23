import { notFound, redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import {
  listAreaNames,
  listBoothLocationNames,
  listLeadSourceNames,
  listPackageNames,
} from "@/lib/admin/areas/queries";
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
  // `write`, not `view` (Task 13 review): this page is a form whose only
  // purpose is to submit. Gating it on `view` rendered a fully enabled form
  // for a user whose role can read but not write — the server action then
  // rejected the submit, after they had filled the whole thing in. That is
  // the "enabled-but-server-blocked" affordance this task exists to remove,
  // and it matches how `../team/new/page.tsx` already redirects a user who
  // cannot manage the roster. The list pages hide the entry-point button for
  // these users; this closes the typed-URL path to the same form.
  requirePermissionOrRedirect(ctx, Feature.LEADS, "write");

  const { id } = await params;
  const [lead, salesPeople, areas, boothLocations, leadSources, packages] = await Promise.all([
    getScopedLeadById(ctx, id),
    listScopedSalesPeople(ctx),
    listAreaNames(),
    listBoothLocationNames(),
    listLeadSourceNames(),
    listPackageNames(),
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
        leadSources={leadSources}
        packages={packages}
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
