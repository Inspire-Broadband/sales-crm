import { z } from "zod";
import { Feature } from "@/generated/prisma/enums";
import { ALL_FEATURES } from "../../../prisma/seed-data";

/**
 * Zod schema for the "+ নতুন Role" name field
 * (`src/app/(protected)/admin/roles/actions.ts`'s `createRole`). The `Role`
 * table's `name` column is `@unique` — a duplicate name surfaces as a P2002
 * from Prisma, handled separately in `@/lib/roles/queries.ts`, not here.
 */
export const roleNameSchema = z.object({
  name: z.string().trim().min(1, "Role-এর নাম দিন"),
});

const permissionRowSchema = z.object({
  feature: z.enum(Feature),
  view: z.boolean(),
  read: z.boolean(),
  write: z.boolean(),
  delete: z.boolean(),
});

/**
 * Zod schema for the Role Management grid's Save payload — a full
 * 10-feature permission matrix for one role, sent as a plain array (not
 * `FormData`; `RoleEditor`, a client component, calls the `saveRolePermissions`
 * Server Action directly with structured JS values rather than through a
 * `<form action>`). Validated server-side regardless — never trust a
 * client-constructed payload just because it's TypeScript-typed on the way
 * out.
 *
 * Enforces the same "every role always has exactly one Permission row per
 * Feature, no gaps, no dupes" convention `prisma/seed-data.ts` establishes
 * for the seeded roles (see its `buildRoleDefinitions` doc comment) — a
 * partial or duplicated payload is rejected rather than silently applied.
 */
export const rolePermissionsSchema = z.array(permissionRowSchema).refine(
  (rows) => {
    const seen = new Set(rows.map((row) => row.feature));
    return seen.size === rows.length && ALL_FEATURES.every((feature) => seen.has(feature));
  },
  { message: "সব feature-এর জন্য permission row থাকতে হবে (ঠিক ১০টি, ডুপ্লিকেট ছাড়া)" },
);

export type RolePermissionsInput = z.input<typeof rolePermissionsSchema>;
export type RolePermissionsValues = z.output<typeof rolePermissionsSchema>;
