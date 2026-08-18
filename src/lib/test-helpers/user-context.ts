import { buildRoleDefinitions, ROLE_NAMES } from "../../../prisma/seed-data";
import type { UserContext } from "@/lib/scope";

/**
 * Builds a `UserContext` fixture whose `role.permissions` come straight
 * from `prisma/seed-data.ts`'s `buildRoleDefinitions()` — the same function
 * `prisma/seed.ts` calls to populate the database — rather than a
 * hand-rolled permission matrix that could silently drift from what's
 * actually seeded. Shared by `scope.test.ts` and `permissions.test.ts`.
 */
export function contextForRole(
  roleName: (typeof ROLE_NAMES)[keyof typeof ROLE_NAMES],
  overrides: Partial<Pick<UserContext, "userId" | "linkedSalesPersonId">> = {},
): UserContext {
  const roleDefinition = buildRoleDefinitions().find((role) => role.name === roleName);
  if (!roleDefinition) {
    throw new Error(`No seeded role definition named "${roleName}"`);
  }

  return {
    userId: overrides.userId ?? "user-1",
    linkedSalesPersonId:
      overrides.linkedSalesPersonId !== undefined ? overrides.linkedSalesPersonId : null,
    role: {
      id: `role-${roleDefinition.name}`,
      name: roleDefinition.name,
      permissions: Object.entries(roleDefinition.permissions).map(([feature, flags]) => ({
        feature,
        ...flags,
      })) as UserContext["role"]["permissions"],
    },
  };
}

export { ROLE_NAMES };
