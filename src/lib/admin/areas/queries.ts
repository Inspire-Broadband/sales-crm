import { prisma } from "@/lib/prisma";

/**
 * `Area`/`BoothLocation` (`prisma/schema.prisma`) are global reference
 * lists, not scoped by sales person — they exist purely to keep spelling
 * consistent on the Lead form's free-text `area`/`boothLocation` fields
 * (`<datalist>` suggestions, see `src/app/(protected)/leads/lead-form.tsx`)
 * and to populate the Administration → Areas admin screen
 * (`src/app/(protected)/admin/areas/page.tsx`). Every user who can see the
 * Lead form needs the full list regardless of their own scope, so — unlike
 * every Lead/Customer/SalesPerson query in this codebase — these
 * deliberately take no `UserContext`/`getScopedWhere`.
 */
export async function listAreas() {
  return prisma.area.findMany({ orderBy: { name: "asc" } });
}

export async function listBoothLocations() {
  return prisma.boothLocation.findMany({ orderBy: { name: "asc" } });
}

/** Just the names, for the Lead form's `<datalist>` (`lead-form.tsx`) — it only ever needs the strings, not the ids. */
export async function listAreaNames(): Promise<string[]> {
  return (await listAreas()).map((a) => a.name);
}

export async function listBoothLocationNames(): Promise<string[]> {
  return (await listBoothLocations()).map((b) => b.name);
}
