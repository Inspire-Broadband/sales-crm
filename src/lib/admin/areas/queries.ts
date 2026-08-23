import { prisma } from "@/lib/prisma";

/**
 * `Area`/`BoothLocation`/`LeadSource`/`Package` (`prisma/schema.prisma`) are
 * global reference lists, not scoped by sales person — they exist purely to
 * keep spelling consistent (`Area`/`BoothLocation`/`Package`, `<datalist>`
 * suggestions) or to drive a real `<select>` (`LeadSource`, since sources
 * feed reporting/export and free-text variants would fragment those) on the
 * Lead/Customer forms' fields
 * (`src/app/(protected)/leads/lead-form.tsx`/`.../customers/customer-form.tsx`)
 * and to populate the Administration → Areas admin screen
 * (`src/app/(protected)/admin/areas/page.tsx`). Every user who can see those
 * forms needs the full list regardless of their own scope, so — unlike
 * every Lead/Customer/SalesPerson query in this codebase — these
 * deliberately take no `UserContext`/`getScopedWhere`.
 */
export async function listAreas() {
  return prisma.area.findMany({ orderBy: { name: "asc" } });
}

export async function listBoothLocations() {
  return prisma.boothLocation.findMany({ orderBy: { name: "asc" } });
}

export async function listLeadSources() {
  return prisma.leadSource.findMany({ orderBy: { name: "asc" } });
}

export async function listPackages() {
  return prisma.package.findMany({ orderBy: { name: "asc" } });
}

/** Just the names, for the Lead form's `<datalist>`/`<select>` (`lead-form.tsx`) — it only ever needs the strings, not the ids. */
export async function listAreaNames(): Promise<string[]> {
  return (await listAreas()).map((a) => a.name);
}

export async function listBoothLocationNames(): Promise<string[]> {
  return (await listBoothLocations()).map((b) => b.name);
}

export async function listLeadSourceNames(): Promise<string[]> {
  return (await listLeadSources()).map((s) => s.name);
}

export async function listPackageNames(): Promise<string[]> {
  return (await listPackages()).map((p) => p.name);
}
