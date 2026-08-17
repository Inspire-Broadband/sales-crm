/**
 * Pure, DB-free construction of the default role/permission matrix.
 *
 * Kept separate from seed.ts so the permission matrix can be unit-tested
 * (see prisma/seed-data.test.ts) without needing a live database.
 */
import { Feature } from "../src/generated/prisma/enums";

export interface PermissionFlags {
  view: boolean;
  read: boolean;
  write: boolean;
  delete: boolean;
}

export interface RoleDefinition {
  name: string;
  /** One entry per Feature — every role gets an explicit row for every feature. */
  permissions: Record<Feature, PermissionFlags>;
}

/** All ten features in schema-declaration order. */
export const ALL_FEATURES: Feature[] = [
  Feature.DASHBOARD,
  Feature.LEADS,
  Feature.FOLLOWUP,
  Feature.CUSTOMERS,
  Feature.TEAM,
  Feature.REPORT,
  Feature.SEARCH,
  Feature.EXPORT_IMPORT,
  Feature.ADMIN_USERS,
  Feature.ROLE_MANAGEMENT,
];

/** Features Sales Agent may view/read/write (but not delete). */
const SALES_AGENT_RWV_FEATURES: readonly Feature[] = [
  Feature.DASHBOARD,
  Feature.LEADS,
  Feature.FOLLOWUP,
  Feature.CUSTOMERS,
  Feature.SEARCH,
];

/** Features Manager has no access to (admin/role administration). */
const MANAGER_NO_ACCESS_FEATURES: readonly Feature[] = [
  Feature.ADMIN_USERS,
  Feature.ROLE_MANAGEMENT,
];

function allTrue(): PermissionFlags {
  return { view: true, read: true, write: true, delete: true };
}

function allFalse(): PermissionFlags {
  return { view: false, read: false, write: false, delete: false };
}

function viewReadWriteOnly(): PermissionFlags {
  return { view: true, read: true, write: true, delete: false };
}

function permissionsFor(
  resolve: (feature: Feature) => PermissionFlags,
): Record<Feature, PermissionFlags> {
  const entries = ALL_FEATURES.map(
    (feature) => [feature, resolve(feature)] as const,
  );
  return Object.fromEntries(entries) as Record<Feature, PermissionFlags>;
}

export const ROLE_NAMES = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  SALES_AGENT: "Sales Agent",
} as const;

/**
 * Builds the 3 default role definitions with a full 10-feature Permission
 * row each (30 rows total). Manager's ADMIN_USERS/ROLE_MANAGEMENT rows are
 * explicit all-false rows rather than omitted rows — see task-2-report.md
 * for the rationale (every role always has exactly one Permission row per
 * Feature, so a permission-check helper never has to special-case a
 * missing row as "no access").
 */
export function buildRoleDefinitions(): RoleDefinition[] {
  return [
    {
      name: ROLE_NAMES.ADMIN,
      permissions: permissionsFor(() => allTrue()),
    },
    {
      name: ROLE_NAMES.MANAGER,
      permissions: permissionsFor((feature) =>
        MANAGER_NO_ACCESS_FEATURES.includes(feature) ? allFalse() : allTrue(),
      ),
    },
    {
      name: ROLE_NAMES.SALES_AGENT,
      permissions: permissionsFor((feature) =>
        SALES_AGENT_RWV_FEATURES.includes(feature)
          ? viewReadWriteOnly()
          : allFalse(),
      ),
    },
  ];
}
