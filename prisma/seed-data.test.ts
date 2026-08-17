import { describe, expect, it } from "vitest";
import { Feature } from "../src/generated/prisma/enums";
import { ALL_FEATURES, buildRoleDefinitions, ROLE_NAMES } from "./seed-data";

const ALL_TRUE = { view: true, read: true, write: true, delete: true };
const ALL_FALSE = { view: false, read: false, write: false, delete: false };
const VIEW_READ_WRITE_ONLY = {
  view: true,
  read: true,
  write: true,
  delete: false,
};

describe("buildRoleDefinitions", () => {
  it("returns exactly 3 roles named Admin, Manager, Sales Agent", () => {
    const roles = buildRoleDefinitions();
    expect(roles).toHaveLength(3);
    expect(roles.map((r) => r.name)).toEqual([
      ROLE_NAMES.ADMIN,
      ROLE_NAMES.MANAGER,
      ROLE_NAMES.SALES_AGENT,
    ]);
  });

  it("gives every role a Permission entry for all 10 Feature values", () => {
    expect(ALL_FEATURES).toHaveLength(10);

    for (const role of buildRoleDefinitions()) {
      const features = Object.keys(role.permissions).sort();
      expect(features).toEqual([...ALL_FEATURES].sort());
    }
  });

  it("gives Admin view/read/write/delete = true for every feature", () => {
    const admin = buildRoleDefinitions().find(
      (r) => r.name === ROLE_NAMES.ADMIN,
    )!;

    for (const feature of ALL_FEATURES) {
      expect(admin.permissions[feature]).toEqual(ALL_TRUE);
    }
  });

  it("gives Manager full access to every feature except ADMIN_USERS and ROLE_MANAGEMENT", () => {
    const manager = buildRoleDefinitions().find(
      (r) => r.name === ROLE_NAMES.MANAGER,
    )!;

    const noAccessFeatures = new Set<Feature>([
      Feature.ADMIN_USERS,
      Feature.ROLE_MANAGEMENT,
    ]);

    for (const feature of ALL_FEATURES) {
      if (noAccessFeatures.has(feature)) {
        expect(manager.permissions[feature]).toEqual(ALL_FALSE);
      } else {
        expect(manager.permissions[feature]).toEqual(ALL_TRUE);
      }
    }
  });

  it("gives Sales Agent view/read/write (no delete) on DASHBOARD/LEADS/FOLLOWUP/CUSTOMERS/SEARCH and no access elsewhere", () => {
    const salesAgent = buildRoleDefinitions().find(
      (r) => r.name === ROLE_NAMES.SALES_AGENT,
    )!;

    const rwvFeatures = new Set<Feature>([
      Feature.DASHBOARD,
      Feature.LEADS,
      Feature.FOLLOWUP,
      Feature.CUSTOMERS,
      Feature.SEARCH,
    ]);
    const noAccessFeatures = new Set<Feature>([
      Feature.TEAM,
      Feature.REPORT,
      Feature.EXPORT_IMPORT,
      Feature.ADMIN_USERS,
      Feature.ROLE_MANAGEMENT,
    ]);

    // Sanity: every feature is accounted for in exactly one bucket.
    expect(rwvFeatures.size + noAccessFeatures.size).toBe(
      ALL_FEATURES.length,
    );

    for (const feature of ALL_FEATURES) {
      if (rwvFeatures.has(feature)) {
        expect(salesAgent.permissions[feature]).toEqual(VIEW_READ_WRITE_ONLY);
      } else {
        expect(noAccessFeatures.has(feature)).toBe(true);
        expect(salesAgent.permissions[feature]).toEqual(ALL_FALSE);
      }
    }
  });

  it("is a pure function: repeated calls produce equal but independent objects", () => {
    const first = buildRoleDefinitions();
    const second = buildRoleDefinitions();

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first[0].permissions).not.toBe(second[0].permissions);
  });
});
