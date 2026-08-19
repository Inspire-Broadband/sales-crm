import { describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";
import type { UserContext } from "@/lib/scope";
import { buildNavModel } from "./nav-model";

/**
 * The sidebar's contents are the one place in Task 13's UI where a wrong
 * answer is user-visible on *every* page, so this pins the mapping down
 * against the real seeded role matrix (`prisma/seed-data.ts`, via
 * `contextForRole`) rather than a hand-written permission fixture.
 */
function itemIds(ctx: UserContext) {
  return buildNavModel(ctx, 0).items.map((item) => item.id);
}

function adminIds(ctx: UserContext) {
  return buildNavModel(ctx, 0).adminItems.map((item) => item.id);
}

describe("buildNavModel", () => {
  it("gives Admin every nav item, the Administration group and all data tools", () => {
    const ctx = contextForRole(ROLE_NAMES.ADMIN);

    expect(itemIds(ctx)).toEqual([
      "dashboard",
      "leads",
      "followups",
      "customers",
      "team",
      "report",
      "search",
    ]);
    expect(adminIds(ctx)).toEqual(["admin-users", "role-management", "areas"]);
    expect(buildNavModel(ctx, 0).tools).toEqual({
      excelExport: true,
      jsonBackup: true,
      jsonRestore: true,
    });
  });

  it("hides Administration and the backup tools from Manager, who keeps Excel export", () => {
    const ctx = contextForRole(ROLE_NAMES.MANAGER);

    expect(itemIds(ctx)).toContain("team");
    expect(itemIds(ctx)).toContain("report");
    expect(adminIds(ctx)).toEqual([]);
    expect(buildNavModel(ctx, 0).tools).toEqual({
      excelExport: true,
      jsonBackup: false,
      jsonRestore: false,
    });
  });

  it("gives Sales Agent only the five features their role can view", () => {
    const ctx = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: "sp-1" });

    // Exactly the SALES_AGENT_RWV_FEATURES set from prisma/seed-data.ts.
    expect(itemIds(ctx)).toEqual(["dashboard", "leads", "followups", "customers", "search"]);
    expect(adminIds(ctx)).toEqual([]);
    expect(buildNavModel(ctx, 0).tools).toEqual({
      excelExport: false,
      jsonBackup: false,
      jsonRestore: false,
    });
  });

  it("derives visibility from the permission matrix, not the role name", () => {
    // Same role name, DASHBOARD view revoked — the item must disappear.
    const ctx = contextForRole(ROLE_NAMES.ADMIN);
    const dashboard = ctx.role.permissions.find((p) => p.feature === Feature.DASHBOARD);
    if (!dashboard) throw new Error("fixture is missing a DASHBOARD permission row");
    dashboard.view = false;

    expect(itemIds(ctx)).not.toContain("dashboard");
    expect(itemIds(ctx)).toContain("leads");
  });

  it("only shows the Follow-ups badge when something is due", () => {
    const ctx = contextForRole(ROLE_NAMES.ADMIN);

    expect(buildNavModel(ctx, 3).items.find((i) => i.id === "followups")?.count).toBe(3);
    expect(buildNavModel(ctx, 0).items.find((i) => i.id === "followups")?.count).toBe(0);
  });

  it("keeps Areas on ADMIN_USERS, since it has no Feature of its own", () => {
    const ctx = contextForRole(ROLE_NAMES.ADMIN);
    const adminUsers = ctx.role.permissions.find((p) => p.feature === Feature.ADMIN_USERS);
    if (!adminUsers) throw new Error("fixture is missing an ADMIN_USERS permission row");
    adminUsers.view = false;

    expect(adminIds(ctx)).toEqual(["role-management"]);
  });
});
