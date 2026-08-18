import { describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import {
  getCurrentUserContext,
  getScopedWhere,
  type SessionGetter,
  type UserContextRow,
  type UserContextUserLookup,
} from "./scope";
import { contextForRole, ROLE_NAMES } from "./test-helpers/user-context";

function stubSession(userId: string | null): SessionGetter {
  return async () => (userId ? { user: { userId } } : null);
}

function stubUserLookup(row: UserContextRow | null): UserContextUserLookup {
  return {
    user: {
      findUnique: async () => row,
    },
  };
}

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

describe("getCurrentUserContext", () => {
  it("returns null when there is no session, without querying the db", async () => {
    let dbCalled = false;
    const userLookup: UserContextUserLookup = {
      user: {
        findUnique: async () => {
          dbCalled = true;
          return null;
        },
      },
    };

    const result = await getCurrentUserContext(stubSession(null), userLookup);

    expect(result).toBeNull();
    expect(dbCalled).toBe(false);
  });

  it("returns null when the session's user id has no matching User row (e.g. deleted after the JWT was issued)", async () => {
    const result = await getCurrentUserContext(stubSession("user-deleted"), stubUserLookup(null));

    expect(result).toBeNull();
  });

  it("returns the UserContext shape (role.permissions + linkedSalesPersonId) when the session and User row both exist", async () => {
    const row: UserContextRow = {
      id: "user-1",
      linkedSalesPersonId: "sp-42",
      role: {
        id: "role-sales-agent",
        name: "Sales Agent",
        permissions: [
          { feature: Feature.LEADS, view: true, read: true, write: true, delete: false },
          { feature: Feature.TEAM, view: false, read: false, write: false, delete: false },
        ],
      },
    };

    const result = await getCurrentUserContext(stubSession("user-1"), stubUserLookup(row));

    expect(result).toEqual({
      userId: "user-1",
      linkedSalesPersonId: "sp-42",
      role: {
        id: "role-sales-agent",
        name: "Sales Agent",
        permissions: [
          { feature: Feature.LEADS, view: true, read: true, write: true, delete: false },
          { feature: Feature.TEAM, view: false, read: false, write: false, delete: false },
        ],
      },
    });
  });

  it("preserves a null linkedSalesPersonId (unlinked Admin/Manager) rather than coercing it", async () => {
    const row: UserContextRow = {
      id: "user-admin",
      linkedSalesPersonId: null,
      role: { id: "role-admin", name: "Admin", permissions: [] },
    };

    const result = await getCurrentUserContext(stubSession("user-admin"), stubUserLookup(row));

    expect(result?.linkedSalesPersonId).toBeNull();
  });

  it("looks the user up by the session's userId", async () => {
    let lookedUpId: string | undefined;
    const userLookup: UserContextUserLookup = {
      user: {
        findUnique: async ({ where }) => {
          lookedUpId = where.id;
          return null;
        },
      },
    };

    await getCurrentUserContext(stubSession("user-xyz"), userLookup);

    expect(lookedUpId).toBe("user-xyz");
  });
});
