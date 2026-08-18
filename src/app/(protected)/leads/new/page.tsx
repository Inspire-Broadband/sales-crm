import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listAreaNames, listBoothLocationNames } from "@/lib/admin/areas/queries";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { createLead } from "../actions";
import { LeadForm } from "../lead-form";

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
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">নতুন Lead যোগ করুন</h1>
      <LeadForm
        action={createLead}
        salesPeople={salesPeople}
        areas={areas}
        boothLocations={boothLocations}
        submitLabel="যোগ করুন"
      />
    </div>
  );
}
