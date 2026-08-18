import { describe, expect, it } from "vitest";
import { getScopedWhere } from "./scope";
import { contextForRole, ROLE_NAMES } from "./test-helpers/user-context";

describe("getScopedWhere", () => {
  it("returns {} for an unlinked user (e.g. Admin) — sees everything", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });
    expect(getScopedWhere(admin)).toEqual({});
  });

  it("returns {} for an unlinked user (e.g. Manager) — sees everything", () => {
    const manager = contextForRole(ROLE_NAMES.MANAGER, { linkedSalesPersonId: null });
    expect(getScopedWhere(manager)).toEqual({});
  });

  it("returns { salesPersonId } for a linked Sales Agent — scoped to their own rows", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT, {
      linkedSalesPersonId: "sp-123",
    });
    expect(getScopedWhere(salesAgent)).toEqual({ salesPersonId: "sp-123" });
  });

  it("does not include a salesPersonId key at all when unlinked (not merely undefined)", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });
    const where = getScopedWhere(admin);
    expect(Object.keys(where)).toEqual([]);
    expect("salesPersonId" in where).toBe(false);
  });
});
