import { z } from "zod";

/**
 * `FormData.get(...)` yields `string | null`; a blank/never-filled optional
 * text input yields `""` or `null`. Both should behave like "not provided"
 * — same rationale/behavior as every other validation module's helper of
 * the same name (kept as a private, unexported copy here, matching how
 * `lead.ts`/`customer.ts`/`sales-person.ts` each keep their own copy
 * rather than sharing one).
 */
function emptyToUndefined(value: unknown): unknown {
  if (value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

function optionalTrimmedString() {
  return z.preprocess(emptyToUndefined, z.string().trim().optional());
}

export const MIN_PASSWORD_LENGTH = 6;
export const PASSWORD_MIN_LENGTH_MESSAGE = `Password অন্তত ${MIN_PASSWORD_LENGTH} ক্যারেক্টার হতে হবে`;

/**
 * The one password-strength rule this app enforces, shared by every path
 * that ever sets a `User.passwordHash` — the Admin Users form
 * (`createUserSchema`/`updateUserSchema` below) and the forced
 * change-password screen (`src/app/change-password/actions.ts`). Before
 * this was extracted, `change-password/actions.ts` enforced only
 * "non-empty" via its own hand-rolled check, so the very first thing a
 * freshly seeded admin could do post-login was set a one-character
 * password. Exported so both call sites validate against the exact same
 * rule instead of two copies that can silently drift apart.
 */
export const passwordSchema = z.string().min(MIN_PASSWORD_LENGTH, PASSWORD_MIN_LENGTH_MESSAGE);

/**
 * Zod schema for creating a `User` through the Admin Users form
 * (`src/app/(protected)/admin/users/`). `password` is required here — an
 * admin-created account must start with *some* password (hashed via
 * `@/lib/auth/password.ts`'s `hashPassword` before this schema's output
 * ever reaches Prisma). `linkedSalesPersonId` stays optional/free — most
 * Admin/Manager accounts have none.
 */
export const createUserSchema = z.object({
  name: z.string().trim().min(1, "Name দিন"),
  username: z.string().trim().min(1, "Username দিন"),
  password: passwordSchema,
  roleId: z.string().trim().min(1, "Role বাছাই করুন"),
  linkedSalesPersonId: optionalTrimmedString(),
});

/**
 * Zod schema for editing an existing `User`. `password` is optional here —
 * a blank field means "leave the current password unchanged", the same
 * "leave blank to skip" convention `sales-person.ts`'s optional fields
 * use, just applied to a field that's otherwise validated when present.
 */
export const updateUserSchema = z.object({
  name: z.string().trim().min(1, "Name দিন"),
  username: z.string().trim().min(1, "Username দিন"),
  password: z.preprocess(emptyToUndefined, passwordSchema.optional()),
  roleId: z.string().trim().min(1, "Role বাছাই করুন"),
  linkedSalesPersonId: optionalTrimmedString(),
});

export type CreateUserInput = z.input<typeof createUserSchema>;
export type CreateUserValues = z.output<typeof createUserSchema>;
export type UpdateUserValues = z.output<typeof updateUserSchema>;
