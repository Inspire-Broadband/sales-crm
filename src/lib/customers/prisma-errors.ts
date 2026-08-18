import { Prisma } from "@/generated/prisma/client";
import { uniqueConstraintFields } from "@/lib/leads/prisma-errors";

/**
 * Was this error a P2002 unique-constraint violation on `Customer.sourceLeadId`
 * specifically? `sourceLeadId` is `@unique` (`prisma/schema.prisma`) — this is
 * what `convertLeadToCustomerIfWon` (`./convert-lead-to-customer.ts`) checks
 * for to detect "another concurrent transaction already converted this exact
 * lead" and treat it as a benign lost race rather than a real error.
 *
 * Reuses `uniqueConstraintFields` from `@/lib/leads/prisma-errors` — the
 * P2002-field-extraction logic isn't Lead-specific, it just lives in the
 * module Task 6 created it in (same reuse pattern as
 * `@/lib/leads/queries`'s `listScopedSalesPeople`).
 */
export function isUniqueSourceLeadIdViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    uniqueConstraintFields(error).includes("sourceLeadId")
  );
}
