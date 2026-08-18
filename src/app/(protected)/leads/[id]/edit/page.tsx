import { notFound, redirect } from "next/navigation";
import { getScopedLeadById, listScopedSalesPeople } from "@/lib/leads/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { updateLead } from "../../actions";
import { LeadForm } from "../../lead-form";

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  const { id } = await params;
  const [lead, salesPeople] = await Promise.all([
    getScopedLeadById(ctx, id),
    listScopedSalesPeople(ctx),
  ]);

  // Not found, or found but outside ctx's scope — getScopedLeadById already
  // folds those two cases together (see src/lib/leads/queries.ts), so a
  // linked Sales Agent can't distinguish "doesn't exist" from "isn't mine".
  if (!lead) notFound();

  const updateLeadWithId = updateLead.bind(null, lead.id);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">Lead সম্পাদনা করুন</h1>
      <LeadForm
        lead={lead}
        action={updateLeadWithId}
        salesPeople={salesPeople}
        submitLabel="আপডেট করুন"
      />
    </div>
  );
}
