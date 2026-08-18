import { Prisma } from "@/generated/prisma/client";

/**
 * Extracts the offending column name(s) from a Prisma `P2002` unique-
 * constraint error's `meta`. Verified against a live Postgres instance
 * (`prisma/seed.ts`'s `@prisma/adapter-pg` driver-adapter setup, which this
 * app's shared client — `src/lib/prisma.ts` — also uses): under the driver
 * adapter, `meta.target` is **not** populated the classic way — the field
 * list instead lives at `meta.driverAdapterError.cause.constraint.fields`.
 * Both shapes are checked so this keeps working if that ever changes back
 * (e.g. a future Prisma version, or swapping the driver adapter).
 */
export function uniqueConstraintFields(error: Prisma.PrismaClientKnownRequestError): string[] {
  const meta = error.meta as
    | {
        target?: unknown;
        driverAdapterError?: { cause?: { constraint?: { fields?: unknown } } };
      }
    | undefined;

  if (Array.isArray(meta?.target)) return meta.target as string[];

  const adapterFields = meta?.driverAdapterError?.cause?.constraint?.fields;
  if (Array.isArray(adapterFields)) return adapterFields as string[];

  return [];
}

/** Was this error a P2002 unique-constraint violation on the `phone` column specifically? */
export function isUniquePhoneViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    uniqueConstraintFields(error).includes("phone")
  );
}
