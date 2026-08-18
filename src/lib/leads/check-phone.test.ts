import { describe, expect, it } from "vitest";
import {
  buildDuplicateLeadWhere,
  findDuplicateLead,
  type DuplicateLeadLookup,
} from "./check-phone";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";

/**
 * A minimal in-memory "Lead table" plus a `DuplicateLeadLookup` stub that
 * applies `buildDuplicateLeadWhere`'s where-clause fields (phone,
 * salesPersonId, id-not-equal) the same way Postgres/Prisma would. This
 * lets the scoping behavior be verified without a real database — see
 * `src/lib/scope.ts`'s `getScopedWhere` tests for the same pattern.
 */
interface FakeLeadRow {
  id: string;
  phone: string;
  name: string;
  entryDate: Date;
  salesPersonId: string | null;
  salesPersonName: string | null;
}

function fakeDb(rows: FakeLeadRow[]): DuplicateLeadLookup {
  return {
    lead: {
      findFirst: async ({ where }) => {
        const match = rows.find((row) => {
          if (row.phone !== where.phone) return false;
          if ("salesPersonId" in where && row.salesPersonId !== where.salesPersonId) return false;
          if (where.id && "not" in where.id && row.id === where.id.not) return false;
          return true;
        });
        if (!match) return null;
        return {
          name: match.name,
          entryDate: match.entryDate,
          salesPerson: match.salesPersonName ? { name: match.salesPersonName } : null,
        };
      },
    },
  };
}

const AGENT_A = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: "sp-agent-a" });
const AGENT_B = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: "sp-agent-b" });
const ADMIN = contextForRole(ROLE_NAMES.ADMIN, { linkedSalesPersonId: null });

const rows: FakeLeadRow[] = [
  {
    id: "lead-a1",
    phone: "01711111111",
    name: "Agent A's Lead",
    entryDate: new Date("2026-01-10T00:00:00.000Z"),
    salesPersonId: "sp-agent-a",
    salesPersonName: "Agent A",
  },
  {
    id: "lead-b1",
    phone: "01722222222",
    name: "Agent B's Lead",
    entryDate: new Date("2026-02-15T00:00:00.000Z"),
    salesPersonId: "sp-agent-b",
    salesPersonName: "Agent B",
  },
];

describe("buildDuplicateLeadWhere", () => {
  it("scopes to the linked sales person for a Sales Agent", () => {
    expect(buildDuplicateLeadWhere(AGENT_A, "01711111111")).toEqual({
      phone: "01711111111",
      salesPersonId: "sp-agent-a",
    });
  });

  it("has no salesPersonId filter for an unlinked user (Admin/Manager)", () => {
    const where = buildDuplicateLeadWhere(ADMIN, "01711111111");
    expect(where).toEqual({ phone: "01711111111" });
    expect("salesPersonId" in where).toBe(false);
  });

  it("adds an id-not-equal filter when excludeId is given", () => {
    expect(buildDuplicateLeadWhere(AGENT_A, "01711111111", "lead-a1")).toEqual({
      phone: "01711111111",
      salesPersonId: "sp-agent-a",
      id: { not: "lead-a1" },
    });
  });

  it("omits the id filter when excludeId is null/undefined", () => {
    expect("id" in buildDuplicateLeadWhere(AGENT_A, "01711111111", null)).toBe(false);
    expect("id" in buildDuplicateLeadWhere(AGENT_A, "01711111111", undefined)).toBe(false);
  });
});

describe("findDuplicateLead — scoping", () => {
  it("a linked agent's check finds their own lead by phone", async () => {
    const result = await findDuplicateLead(AGENT_A, "01711111111", null, fakeDb(rows));
    expect(result.duplicate).toBe(true);
    expect(result.name).toBe("Agent A's Lead");
    expect(result.salesPerson).toBe("Agent A");
    expect(result.entryDate).toBe("2026-01-10");
  });

  it("a linked agent's check never matches another agent's lead with the same-shaped data — Agent A checking Agent B's phone finds nothing", async () => {
    const result = await findDuplicateLead(AGENT_A, "01722222222", null, fakeDb(rows));
    expect(result).toEqual({ duplicate: false });
  });

  it("symmetric: Agent B checking Agent A's phone finds nothing either", async () => {
    const result = await findDuplicateLead(AGENT_B, "01711111111", null, fakeDb(rows));
    expect(result).toEqual({ duplicate: false });
  });

  it("an unlinked user (Admin) sees duplicates across every agent", async () => {
    const forAgentAPhone = await findDuplicateLead(ADMIN, "01711111111", null, fakeDb(rows));
    const forAgentBPhone = await findDuplicateLead(ADMIN, "01722222222", null, fakeDb(rows));
    expect(forAgentAPhone.duplicate).toBe(true);
    expect(forAgentBPhone.duplicate).toBe(true);
  });

  it("excludeId lets an agent edit their own lead without flagging it as its own duplicate", async () => {
    const result = await findDuplicateLead(AGENT_A, "01711111111", "lead-a1", fakeDb(rows));
    expect(result).toEqual({ duplicate: false });
  });

  it("a phone that doesn't exist anywhere is never a duplicate", async () => {
    const result = await findDuplicateLead(AGENT_A, "01799999999", null, fakeDb(rows));
    expect(result).toEqual({ duplicate: false });
  });
});
