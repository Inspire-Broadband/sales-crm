import { describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import { ALL_FEATURES } from "../../../prisma/seed-data";
import { buildAllOffPermissionRows, canDeleteRole } from "./queries";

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
