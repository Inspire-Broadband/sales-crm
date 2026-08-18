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

/**
 * Was this error a P2002 unique-constraint violation on the compound
 * `Customer(name, phone)` constraint (`@@unique([name, phone])`,
 * `prisma/schema.prisma`)? This is the DB-level backstop for the "global
 * duplicate protection" requirement: `convertLeadToCustomerIfWon`'s
 * `findFirst({ name, phone })` pre-check alone can't close the race between
 * two *different* Leads that share the same name+phone both being marked
 * Won concurrently (Postgres's default Read Committed isolation lets both
 * transactions see "no existing Customer" before either commits) — the
 * `(name, phone)` unique index is what actually closes it: the loser's
 * `create` fails here instead of silently inserting a duplicate.
 *
 * Checks that *both* columns appear in the violated constraint's field list
 * (order isn't guaranteed) rather than an exact-array match, since Prisma's
 * two different P2002 `meta` shapes (see `uniqueConstraintFields`) aren't
 * guaranteed to list columns in the same order the schema declares them.
 */
export function isUniqueNamePhoneViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }
  const fields = uniqueConstraintFields(error);
  return fields.includes("name") && fields.includes("phone");
}
