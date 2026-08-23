import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { EmptyState, PageHeader, PageShell, Panel } from "@/components/ui/layout";
import {
  listAreas,
  listBoothLocations,
  listLeadSources,
  listPackages,
} from "@/lib/admin/areas/queries";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import {
  addArea,
  addBoothLocation,
  addLeadSource,
  addPackage,
  deleteArea,
  deleteBoothLocation,
  deleteLeadSource,
  deletePackage,
} from "./actions";
import { AddReferenceItemForm } from "./add-reference-item-form";
import { DeleteReferenceItemButton } from "./delete-reference-item-button";

const chipClass =
  "inline-flex items-center rounded-full border border-line bg-paper px-3 py-1 text-sm text-ink";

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

  const canWrite = hasPermission(ctx, Feature.ADMIN_USERS, "write");
  const canDelete = hasPermission(ctx, Feature.ADMIN_USERS, "delete");

  const [areas, boothLocations, leadSources, packages] = await Promise.all([
    listAreas(),
    listBoothLocations(),
    listLeadSources(),
    listPackages(),
  ]);

  return (
    <PageShell>
      <PageHeader
        title="Areas"
        description="Lead/Customer ফর্মের Area, Sales Booth Location, Lead source ও Package তালিকা এখান থেকে ঠিক করুন"
      />

      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="এলাকা (Area) তালিকা">
          <div className="flex flex-col gap-4">
            {canWrite ? <AddReferenceItemForm action={addArea} placeholder="যেমন: Uttara" /> : null}
            <div className="flex flex-wrap gap-2">
              {areas.length === 0 ? (
                <p className="text-sm text-muted">এখনও কোনো এলাকা যোগ করা হয়নি</p>
              ) : (
                areas.map((area) => (
                  <span key={area.id} className={chipClass}>
                    {area.name}
                    {canDelete ? (
                      <DeleteReferenceItemButton
                        id={area.id}
                        name={area.name}
                        action={deleteArea}
                        kind="এলাকা"
                      />
                    ) : null}
                  </span>
                ))
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="Sales Booth লোকেশন তালিকা"
          description='Lead source-এ "Sales Booth" বাছাই করলে এখান থেকে বুথ suggest করা হবে'
        >
          <div className="flex flex-col gap-4">
            {canWrite ? (
              <AddReferenceItemForm action={addBoothLocation} placeholder="যেমন: Mirpur 10 Booth" />
            ) : null}
            <div className="flex flex-wrap gap-2">
              {boothLocations.length === 0 ? (
                <p className="text-sm text-muted">এখনও কোনো Booth location যোগ করা হয়নি</p>
              ) : (
                boothLocations.map((booth) => (
                  <span key={booth.id} className={chipClass}>
                    {booth.name}
                    {canDelete ? (
                      <DeleteReferenceItemButton
                        id={booth.id}
                        name={booth.name}
                        action={deleteBoothLocation}
                        kind="Booth location"
                      />
                    ) : null}
                  </span>
                ))
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="Lead Source তালিকা"
          description="Lead ফর্মের Lead source ড্রপডাউনে যা যা দেখাবে তা এখান থেকে ঠিক করুন"
        >
          <div className="flex flex-col gap-4">
            {canWrite ? (
              <AddReferenceItemForm action={addLeadSource} placeholder="যেমন: TikTok" />
            ) : null}
            <div className="flex flex-wrap gap-2">
              {leadSources.length === 0 ? (
                <p className="text-sm text-muted">এখনও কোনো Lead source যোগ করা হয়নি</p>
              ) : (
                leadSources.map((source) => (
                  <span key={source.id} className={chipClass}>
                    {source.name}
                    {canDelete ? (
                      <DeleteReferenceItemButton
                        id={source.id}
                        name={source.name}
                        action={deleteLeadSource}
                        kind="Lead source"
                      />
                    ) : null}
                  </span>
                ))
              )}
            </div>
          </div>
        </Panel>

        <Panel title="Package তালিকা" description="Lead/Customer ফর্মের Package suggestion-এ যা যা দেখাবে">
          <div className="flex flex-col gap-4">
            {canWrite ? (
              <AddReferenceItemForm action={addPackage} placeholder="যেমন: 50 Mbps" />
            ) : null}
            <div className="flex flex-wrap gap-2">
              {packages.length === 0 ? (
                <p className="text-sm text-muted">এখনও কোনো Package যোগ করা হয়নি</p>
              ) : (
                packages.map((pkg) => (
                  <span key={pkg.id} className={chipClass}>
                    {pkg.name}
                    {canDelete ? (
                      <DeleteReferenceItemButton
                        id={pkg.id}
                        name={pkg.name}
                        action={deletePackage}
                        kind="Package"
                      />
                    ) : null}
                  </span>
                ))
              )}
            </div>
          </div>
        </Panel>
      </div>

      {!canWrite && !canDelete ? (
        <EmptyState>এই তালিকা পরিবর্তনের permission আপনার নেই — শুধু দেখতে পারবেন।</EmptyState>
      ) : null}
    </PageShell>
  );
}
