import { redirect } from "next/navigation";
import { listScopedSalesPeople } from "@/lib/leads/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { createLead } from "../actions";
import { LeadForm } from "../lead-form";

export default async function NewLeadPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  const salesPeople = await listScopedSalesPeople(ctx);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-xl font-semibold text-ink">নতুন Lead যোগ করুন</h1>
      <LeadForm action={createLead} salesPeople={salesPeople} submitLabel="যোগ করুন" />
    </div>
  );
}
