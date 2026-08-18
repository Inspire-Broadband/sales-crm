import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { listAreas, listBoothLocations } from "@/lib/admin/areas/queries";
import { requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { addArea, addBoothLocation, deleteArea, deleteBoothLocation } from "./actions";
import { AddReferenceItemForm } from "./add-reference-item-form";
import { DeleteReferenceItemButton } from "./delete-reference-item-button";

const chipClass =
  "inline-flex items-center rounded-full border border-line bg-paper px-3 py-1.5 text-sm text-ink";

/**
 * Administration → Areas: add/remove-only CRUD for the `Area`/
 * `BoothLocation` reference lists (`prisma/schema.prisma`) that feed the
 * Lead form's `area`/`boothLocation` `<datalist>` suggestions
 * (`src/app/(protected)/leads/lead-form.tsx`). Mirrors the prototype's
 * `renderAreas()` (`reference/inspire-broadband-crm.html`, ~line 1617) —
 * two side-by-side panels, no edit, just add/delete chips.
 *
 * Gated on `Feature.ADMIN_USERS` (Task 10) — see `./actions.ts`'s doc
 * comment for why Areas/Booths reuses that feature instead of its own.
 */
export default async function AreasAdminPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.ADMIN_USERS, "view");

  const [areas, boothLocations] = await Promise.all([listAreas(), listBoothLocations()]);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Areas</h1>
        <p className="text-sm text-muted">
          Lead ফর্মের Area ও Sales Booth Location suggestion-এ যা যা দেখাবে তা এখান থেকে ঠিক করুন
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="flex flex-col gap-4 rounded border border-line bg-card p-5">
          <h2 className="text-sm font-semibold text-ink">এলাকা (Area) তালিকা</h2>
          <AddReferenceItemForm action={addArea} placeholder="যেমন: Uttara" />
          <div className="flex flex-wrap gap-2">
            {areas.length === 0 ? (
              <p className="text-sm text-muted">এখনও কোনো এলাকা যোগ করা হয়নি</p>
            ) : (
              areas.map((area) => (
                <span key={area.id} className={chipClass}>
                  {area.name}
                  <DeleteReferenceItemButton id={area.id} name={area.name} action={deleteArea} />
                </span>
              ))
            )}
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded border border-line bg-card p-5">
          <h2 className="text-sm font-semibold text-ink">Sales Booth লোকেশন তালিকা</h2>
          <p className="-mt-2 text-xs text-muted">
            Lead source-এ &quot;Sales Booth&quot; বাছাই করলে এখান থেকে বুথ suggest করা হবে
          </p>
          <AddReferenceItemForm action={addBoothLocation} placeholder="যেমন: Mirpur 10 Booth" />
          <div className="flex flex-wrap gap-2">
            {boothLocations.length === 0 ? (
              <p className="text-sm text-muted">এখনও কোনো Booth location যোগ করা হয়নি</p>
            ) : (
              boothLocations.map((booth) => (
                <span key={booth.id} className={chipClass}>
                  {booth.name}
                  <DeleteReferenceItemButton
                    id={booth.id}
                    name={booth.name}
                    action={deleteBoothLocation}
                  />
                </span>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
