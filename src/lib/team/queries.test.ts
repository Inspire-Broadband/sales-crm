import { describe, expect, it } from "vitest";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";
import {
  canManageSalesPeople,
  scopedSalesPersonIdMatches,
  scopedSalesPersonWhere,
} from "./queries";

describe("canManageSalesPeople", () => {
  it("is true for an unlinked Admin — may create/update/delete any SalesPerson/SalesTarget", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });
    expect(canManageSalesPeople(admin)).toBe(true);
  });

  it("is true for an unlinked Manager", () => {
    const manager = contextForRole(ROLE_NAMES.MANAGER, { linkedSalesPersonId: null });
    expect(canManageSalesPeople(manager)).toBe(true);
  });

  /**
   * The behavior this test locks in was the subject of a review finding:
   * the prototype's `renderTeam()` (`reference/inspire-broadband-crm.html`,
   * ~line 1731) hides the edit-sp icon in the *same*
   * `${scope ? '' : ...}` conditional block as delete-sp (and add-sp) —
   * so a linked Sales Agent gets zero write access to the roster, not
   * even to their own row. An earlier version of `updateSalesPerson`/
   * `upsertSalesTarget` allowed a linked agent to edit/target-upsert their
   * own record, reasoning the prototype "never forbids" self-edit — that
   * reading was wrong; it's forbidden by the very same conditional as
   * create/delete.
   */
  it("is false for a linked Sales Agent, even asking about their OWN salesPersonId", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT, {
      linkedSalesPersonId: "sp-self",
    });
    expect(canManageSalesPeople(salesAgent)).toBe(false);
  });
});

describe("scopedSalesPersonWhere", () => {
  it("returns {} for an unlinked user — sees the whole roster", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });
    expect(scopedSalesPersonWhere(admin)).toEqual({});
  });

  it("returns { id: <own> } for a linked Sales Agent — read scoped to their own row", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: "sp-1" });
    expect(scopedSalesPersonWhere(salesAgent)).toEqual({ id: "sp-1" });
  });
});

describe("scopedSalesPersonIdMatches", () => {
  it("is always true for an unlinked user, regardless of id", () => {
    const admin = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });
    expect(scopedSalesPersonIdMatches(admin, "any-id")).toBe(true);
  });

  it("is true for a linked Sales Agent's own id", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: "sp-1" });
    expect(scopedSalesPersonIdMatches(salesAgent, "sp-1")).toBe(true);
  });

  it("is false for a linked Sales Agent asking about a different id", () => {
    const salesAgent = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: "sp-1" });
    expect(scopedSalesPersonIdMatches(salesAgent, "sp-2")).toBe(false);
  });
});
