import { describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import { ALL_FEATURES } from "../../prisma/seed-data";
import { ForbiddenError, hasPermission, requirePermission } from "./permissions";
import { contextForRole, ROLE_NAMES } from "./test-helpers/user-context";

describe("hasPermission", () => {
  describe("Admin", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN);

    it("has access to everything checked", () => {
      const actions = ["view", "read", "write", "delete"] as const;
      for (const feature of ALL_FEATURES) {
        for (const action of actions) {
          expect(hasPermission(admin, feature, action)).toBe(true);
        }
      }
    });
  });

  describe("Manager", () => {
    const manager = contextForRole(ROLE_NAMES.MANAGER);

    it("has no access to ROLE_MANAGEMENT", () => {
      expect(hasPermission(manager, Feature.ROLE_MANAGEMENT, "view")).toBe(false);
      expect(hasPermission(manager, Feature.ROLE_MANAGEMENT, "read")).toBe(false);
      expect(hasPermission(manager, Feature.ROLE_MANAGEMENT, "write")).toBe(false);
      expect(hasPermission(manager, Feature.ROLE_MANAGEMENT, "delete")).toBe(false);
    });

    it("has no access to ADMIN_USERS", () => {
      expect(hasPermission(manager, Feature.ADMIN_USERS, "view")).toBe(false);
    });

    it("has full access to LEADS (everything except the two admin features)", () => {
      expect(hasPermission(manager, Feature.LEADS, "view")).toBe(true);
      expect(hasPermission(manager, Feature.LEADS, "write")).toBe(true);
      expect(hasPermission(manager, Feature.LEADS, "delete")).toBe(true);
    });
  });

  describe("Sales Agent", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT);

    it("can write Leads but not delete them", () => {
      expect(hasPermission(salesAgent, Feature.LEADS, "write")).toBe(true);
      expect(hasPermission(salesAgent, Feature.LEADS, "delete")).toBe(false);
    });

    it("can view/read/write (not delete) Customers and Followup too", () => {
      for (const feature of [Feature.CUSTOMERS, Feature.FOLLOWUP] as const) {
        expect(hasPermission(salesAgent, feature, "view")).toBe(true);
        expect(hasPermission(salesAgent, feature, "read")).toBe(true);
        expect(hasPermission(salesAgent, feature, "write")).toBe(true);
        expect(hasPermission(salesAgent, feature, "delete")).toBe(false);
      }
    });

    it("has no access (view false) to TEAM", () => {
      expect(hasPermission(salesAgent, Feature.TEAM, "view")).toBe(false);
    });

    it("has no access (view false) to ADMIN_USERS", () => {
      expect(hasPermission(salesAgent, Feature.ADMIN_USERS, "view")).toBe(false);
    });

    it("has no access to ROLE_MANAGEMENT or REPORT or EXPORT_IMPORT", () => {
      for (const feature of [
        Feature.ROLE_MANAGEMENT,
        Feature.REPORT,
        Feature.EXPORT_IMPORT,
      ] as const) {
        expect(hasPermission(salesAgent, feature, "view")).toBe(false);
        expect(hasPermission(salesAgent, feature, "read")).toBe(false);
        expect(hasPermission(salesAgent, feature, "write")).toBe(false);
        expect(hasPermission(salesAgent, feature, "delete")).toBe(false);
      }
    });
  });

  it("is pure: never mutates the context it's given", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT);
    const snapshot = JSON.parse(JSON.stringify(salesAgent));
    hasPermission(salesAgent, Feature.LEADS, "delete");
    expect(salesAgent).toEqual(snapshot);
  });

  it("treats a feature missing from ctx.role.permissions as no access, not a throw", () => {
    const ctxWithGap = contextForRole(ROLE_NAMES.ADMIN);
    ctxWithGap.role.permissions = ctxWithGap.role.permissions.filter(
      (p) => p.feature !== Feature.LEADS,
    );
    expect(hasPermission(ctxWithGap, Feature.LEADS, "view")).toBe(false);
  });
});

describe("requirePermission", () => {
  it("does not throw when hasPermission would be true", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN);
    expect(() => requirePermission(admin, Feature.ROLE_MANAGEMENT, "delete")).not.toThrow();
  });

  it("throws ForbiddenError when hasPermission would be false", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT);
    expect(() => requirePermission(salesAgent, Feature.LEADS, "delete")).toThrow(ForbiddenError);
  });

  it("the thrown ForbiddenError carries the feature and action that failed", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT);
    try {
      requirePermission(salesAgent, Feature.TEAM, "view");
      expect.unreachable("expected requirePermission to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenError);
      const forbiddenError = error as ForbiddenError;
      expect(forbiddenError.feature).toBe(Feature.TEAM);
      expect(forbiddenError.action).toBe("view");
    }
  });

  it("Manager: throws for ROLE_MANAGEMENT, does not throw for LEADS", () => {
    const manager = contextForRole(ROLE_NAMES.MANAGER);
    expect(() => requirePermission(manager, Feature.ROLE_MANAGEMENT, "view")).toThrow(
      ForbiddenError,
    );
    expect(() => requirePermission(manager, Feature.LEADS, "delete")).not.toThrow();
  });

  /**
   * Task 10 item 5's literal requirement: a Sales-Agent-role context
   * linked to a SalesPerson, exercised through `requirePermission` (not
   * just `hasPermission`, which the "Sales Agent" `describe` block above
   * already covers) for every feature the brief names, plus the LEADS
   * write/delete asymmetry a linked agent actually relies on day to day
   * (write their own leads, never delete one).
   */
  describe("Sales Agent (linked to a SalesPerson) — RBAC retrofit target features", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT, {
      linkedSalesPersonId: "sp-a",
    });

    it("throws for TEAM (view, and every other action)", () => {
      for (const action of ["view", "read", "write", "delete"] as const) {
        expect(() => requirePermission(salesAgent, Feature.TEAM, action)).toThrow(ForbiddenError);
      }
    });

    it("throws for REPORT", () => {
      for (const action of ["view", "read", "write", "delete"] as const) {
        expect(() => requirePermission(salesAgent, Feature.REPORT, action)).toThrow(
          ForbiddenError,
        );
      }
    });

    it("throws for ADMIN_USERS", () => {
      for (const action of ["view", "read", "write", "delete"] as const) {
        expect(() => requirePermission(salesAgent, Feature.ADMIN_USERS, action)).toThrow(
          ForbiddenError,
        );
      }
    });

    it("throws for ROLE_MANAGEMENT", () => {
      for (const action of ["view", "read", "write", "delete"] as const) {
        expect(() => requirePermission(salesAgent, Feature.ROLE_MANAGEMENT, action)).toThrow(
          ForbiddenError,
        );
      }
    });

    it("throws for LEADS delete", () => {
      expect(() => requirePermission(salesAgent, Feature.LEADS, "delete")).toThrow(
        ForbiddenError,
      );
    });

    it("does NOT throw for LEADS write — a linked agent can still create/update their own leads", () => {
      expect(() => requirePermission(salesAgent, Feature.LEADS, "write")).not.toThrow();
    });
  });
});
