import { prisma as defaultPrisma } from "@/lib/prisma";
import { getScopedWhere, type UserContext } from "@/lib/scope";

export interface CheckPhoneResult {
  duplicate: boolean;
  name?: string;
  salesPerson?: string;
  entryDate?: string;
}

/**
 * Prisma `where` clause for "does a Lead with this phone already exist, in
 * `ctx`'s scope, other than the one currently being edited" — the same
 * scoping rule as every other Lead query (`getScopedWhere`), plus the
 * phone match and an `excludeId` so editing a lead doesn't flag itself as
 * its own duplicate.
 *
 * Exported (and unit-tested) separately from `findDuplicateLead` so the
 * scoping behavior can be verified without a database — see
 * `check-phone.test.ts`.
 */
export function buildDuplicateLeadWhere(
  ctx: UserContext,
  phone: string,
  excludeId?: string | null,
) {
  return {
    phone,
    ...getScopedWhere(ctx),
    ...(excludeId ? { id: { not: excludeId } } : {}),
  };
}

/**
 * The subset of the Prisma client `findDuplicateLead` needs, so tests can
 * pass a stub instead of a real database connection — same
 * dependency-injection pattern as `CredentialsUserLookup`
 * (`src/lib/auth/credentials.ts`) and `UserContextUserLookup`
 * (`src/lib/scope.ts`).
 */
export interface DuplicateLeadLookup {
  lead: {
    findFirst: (args: {
      where: ReturnType<typeof buildDuplicateLeadWhere>;
      select: {
        name: true;
        entryDate: true;
        salesPerson: { select: { name: true } };
      };
    }) => Promise<{
      name: string;
      entryDate: Date;
      salesPerson: { name: string } | null;
    } | null>;
  };
}

/**
 * Server-side counterpart of the prototype's `checkPhoneDuplicate()`
 * (`reference/inspire-broadband-crm.html`): looks up a same-phone Lead
 * within `ctx`'s scope and, if found, returns enough detail (name, sales
 * person, entry date) for the UI to render the same warning copy the
 * prototype showed.
 */
export async function findDuplicateLead(
  ctx: UserContext,
  phone: string,
  excludeId?: string | null,
  db: DuplicateLeadLookup = defaultPrisma,
): Promise<CheckPhoneResult> {
  const existing = await db.lead.findFirst({
    where: buildDuplicateLeadWhere(ctx, phone, excludeId),
    select: {
      name: true,
      entryDate: true,
      salesPerson: { select: { name: true } },
    },
  });

  if (!existing) {
    return { duplicate: false };
  }

  return {
    duplicate: true,
    name: existing.name,
    salesPerson: existing.salesPerson?.name,
    entryDate: existing.entryDate.toISOString().slice(0, 10),
  };
}
