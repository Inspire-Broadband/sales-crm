import { describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import type { RolePermissionsValues } from "@/lib/validation/role";
import { ALL_FEATURES } from "../../../prisma/seed-data";
import {
  buildAllOffPermissionRows,
  canDeleteRole,
  permissionRowsGrant,
  permissionRowsGrantFully,
} from "./queries";

describe("buildAllOffPermissionRows", () => {
  it("returns exactly one row per Feature, all flags false — the '+ নতুন Role' default", () => {
    const rows = buildAllOffPermissionRows();

    expect(rows).toHaveLength(ALL_FEATURES.length);
    expect(new Set(rows.map((r) => r.feature))).toEqual(new Set(ALL_FEATURES));
    for (const row of rows) {
      expect(row.view).toBe(false);
      expect(row.read).toBe(false);
      expect(row.write).toBe(false);
      expect(row.delete).toBe(false);
    }
  });

  it("includes ROLE_MANAGEMENT and ADMIN_USERS among the all-off rows (a new role starts with zero admin access, same as everything else)", () => {
    const rows = buildAllOffPermissionRows();
    const byFeature = new Map(rows.map((r) => [r.feature, r]));

    expect(byFeature.get(Feature.ROLE_MANAGEMENT)).toMatchObject({ view: false, delete: false });
    expect(byFeature.get(Feature.ADMIN_USERS)).toMatchObject({ view: false, delete: false });
  });
});

describe("canDeleteRole", () => {
  it("is false when only one role remains", () => {
    expect(canDeleteRole(1)).toBe(false);
  });

  it("is false for zero (defensive — should never happen, but must not say 'yes, delete')", () => {
    expect(canDeleteRole(0)).toBe(false);
  });

  it("is true when more than one role exists", () => {
    expect(canDeleteRole(2)).toBe(true);
    expect(canDeleteRole(3)).toBe(true);
  });
});

/**
 * Final-review Important finding 5 (second half): `saveRolePermissions`
 * (`app/(protected)/admin/roles/actions.ts`) uses this to reject a Save
 * that would strip `ROLE_MANAGEMENT.write` from the CALLING admin's own
 * currently-held role, before the edit ever reaches `updateRolePermissions`
 * — closing a self-lockout path analogous to `deleteUserAction`'s
 * self-delete guard and `deleteRole`'s last-role guard.
 */
describe("permissionRowsGrant", () => {
  function rowsWith(overrides: Partial<Record<Feature, boolean>>): RolePermissionsValues {
    return ALL_FEATURES.map((feature) => ({
      feature,
      view: true,
      read: true,
      write: overrides[feature] ?? true,
      delete: true,
    }));
  }

  it("is true when the row for that feature grants the action", () => {
    const rows = rowsWith({ [Feature.ROLE_MANAGEMENT]: true });
    expect(permissionRowsGrant(rows, Feature.ROLE_MANAGEMENT, "write")).toBe(true);
  });

  it("is false when the row for that feature denies the action — the exact shape a Save that strips the caller's own Role Management access would submit", () => {
    const rows = rowsWith({ [Feature.ROLE_MANAGEMENT]: false });
    expect(permissionRowsGrant(rows, Feature.ROLE_MANAGEMENT, "write")).toBe(false);
  });

  it("is false (not a throw) when the feature's row is missing from the payload — shouldn't happen given rolePermissionsSchema's all-ten-features refinement, but must fail closed", () => {
    const rows = rowsWith({}).filter((row) => row.feature !== Feature.ROLE_MANAGEMENT);
    expect(permissionRowsGrant(rows, Feature.ROLE_MANAGEMENT, "write")).toBe(false);
  });

  it("checks the requested action independently of the others on the same row", () => {
    const rows: RolePermissionsValues = ALL_FEATURES.map((feature) => ({
      feature,
      view: true,
      read: true,
      write: false,
      delete: true,
    }));
    expect(permissionRowsGrant(rows, Feature.ROLE_MANAGEMENT, "view")).toBe(true);
    expect(permissionRowsGrant(rows, Feature.ROLE_MANAGEMENT, "write")).toBe(false);
  });
});

/**
 * Final-review re-review finding: the prior write-only self-lockout guard
 * in `saveRolePermissions` (`app/(protected)/admin/roles/actions.ts`) let
 * an admin save `ROLE_MANAGEMENT: {view: false, write: true}` on their own
 * role — passing a write-only check but still tripping `/admin/roles`'s
 * VIEW gate (`admin/roles/page.tsx`), leaving them locked out of the page
 * with no in-app recovery. `permissionRowsGrantFully` is the fix: the
 * guard now requires BOTH view and write.
 */
describe("permissionRowsGrantFully", () => {
  function rowsWith(feature: Feature, view: boolean, write: boolean): RolePermissionsValues {
    return ALL_FEATURES.map((f) => ({
      feature: f,
      view: f === feature ? view : true,
      read: true,
      write: f === feature ? write : true,
      delete: true,
    }));
  }

  it("is true when the feature's row grants both view and write", () => {
    const rows = rowsWith(Feature.ROLE_MANAGEMENT, true, true);
    expect(permissionRowsGrantFully(rows, Feature.ROLE_MANAGEMENT)).toBe(true);
  });

  it("is false when write is granted but view is not — the exact shape the prior write-only guard missed", () => {
    const rows = rowsWith(Feature.ROLE_MANAGEMENT, false, true);
    expect(permissionRowsGrantFully(rows, Feature.ROLE_MANAGEMENT)).toBe(false);
  });

  it("is false when view is granted but write is not", () => {
    const rows = rowsWith(Feature.ROLE_MANAGEMENT, true, false);
    expect(permissionRowsGrantFully(rows, Feature.ROLE_MANAGEMENT)).toBe(false);
  });

  it("is false when neither is granted", () => {
    const rows = rowsWith(Feature.ROLE_MANAGEMENT, false, false);
    expect(permissionRowsGrantFully(rows, Feature.ROLE_MANAGEMENT)).toBe(false);
  });
});
