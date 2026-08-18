import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { ConnectionStatus, ConnectionType, LeadStatus } from "@/generated/prisma/enums";
import {
  convertLeadToCustomerIfWon,
  type ConvertLeadToCustomerDb,
  type LeadForConversion,
} from "./convert-lead-to-customer";

interface FakeCustomerRow {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  connectionType: ConnectionType;
  salesPersonId: string | null;
  bill: number;
  joinDate: Date;
  connStatus: ConnectionStatus;
  sourceLeadId: string;
}

function uniqueConstraintError(fields: string[]): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "7.9.1",
    meta: { target: fields },
  });
}

/**
 * In-memory Customer table that enforces the same two unique constraints
 * Postgres does (see `prisma/schema.prisma`'s `Customer` model):
 * `sourceLeadId @unique` and the compound `@@unique([name, phone])`. This
 * is what lets the race tests below actually exercise
 * `convertLeadToCustomerIfWon`'s real race-closing mechanisms (a P2002 on
 * the loser's `create`) rather than merely asserting on call counts.
 * `findFirst`/`create` are both plain (no artificial delay) async
 * functions — see the "concurrent double-mark-as-won" test's comment for
 * why that's still enough to reproduce a genuine race deterministically
 * under Vitest's single-threaded event loop.
 */
function fakeDb(seed: FakeCustomerRow[] = []): {
  db: ConvertLeadToCustomerDb;
  rows: FakeCustomerRow[];
} {
  const rows = [...seed];
  let nextId = seed.length + 1;

  const db: ConvertLeadToCustomerDb = {
    customer: {
      findFirst: async ({ where }) => {
        const match = rows.find((row) => row.name === where.name && row.phone === where.phone);
        return match ? { id: match.id } : null;
      },
      create: async ({ data }) => {
        if (rows.some((row) => row.sourceLeadId === data.sourceLeadId)) {
          throw uniqueConstraintError(["sourceLeadId"]);
        }
        if (rows.some((row) => row.name === data.name && row.phone === data.phone)) {
          throw uniqueConstraintError(["name", "phone"]);
        }
        const row: FakeCustomerRow = { id: `customer-${nextId++}`, ...data };
        rows.push(row);
        return { id: row.id };
      },
    },
  };

  return { db, rows };
}

const WON_LEAD: LeadForConversion = {
  id: "lead-1",
  name: "Rahim Uddin",
  phone: "01712345678",
  area: "Mirpur",
  package: "20 Mbps",
  connectionType: ConnectionType.CORPORATE,
  salesPersonId: "sp-1",
  status: LeadStatus.WON,
};

const TODAY = new Date("2026-08-18T00:00:00.000Z");

describe("convertLeadToCustomerIfWon — not WON", () => {
  it("does nothing and reports not-won for a non-WON status", async () => {
    const { db, rows } = fakeDb();
    const result = await convertLeadToCustomerIfWon(
      db,
      { ...WON_LEAD, status: LeadStatus.NEGOTIATION },
      TODAY,
    );
    expect(result).toEqual({ created: false, reason: "not-won" });
    expect(rows).toHaveLength(0);
  });
});

describe("convertLeadToCustomerIfWon — happy path", () => {
  it("creates a Customer copying every field from the Won lead", async () => {
    const { db, rows } = fakeDb();

    const result = await convertLeadToCustomerIfWon(db, WON_LEAD, TODAY);

    expect(result).toEqual({ created: true });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "Rahim Uddin",
      phone: "01712345678",
      area: "Mirpur",
      package: "20 Mbps",
      connectionType: ConnectionType.CORPORATE,
      salesPersonId: "sp-1",
      bill: 0,
      joinDate: TODAY,
      connStatus: ConnectionStatus.ACTIVE,
      sourceLeadId: "lead-1",
    });
  });

  it("carries a HOME connectionType through just as faithfully as CORPORATE", async () => {
    const { db, rows } = fakeDb();
    const result = await convertLeadToCustomerIfWon(
      db,
      { ...WON_LEAD, connectionType: ConnectionType.HOME },
      TODAY,
    );
    expect(result).toEqual({ created: true });
    expect(rows[0].connectionType).toBe(ConnectionType.HOME);
  });

  it("copies null area/package/salesPersonId through as null, not dropped", async () => {
    const { db, rows } = fakeDb();
    await convertLeadToCustomerIfWon(
      db,
      { ...WON_LEAD, area: null, package: null, salesPersonId: null },
      TODAY,
    );
    expect(rows[0].area).toBeNull();
    expect(rows[0].package).toBeNull();
    expect(rows[0].salesPersonId).toBeNull();
  });
});

describe("convertLeadToCustomerIfWon — existing duplicate", () => {
  it("does not create a second Customer when one with the same name+phone already exists", async () => {
    const { db, rows } = fakeDb([
      {
        id: "customer-existing",
        name: "Rahim Uddin",
        phone: "01712345678",
        area: "Some other area",
        package: null,
        connectionType: ConnectionType.HOME,
        salesPersonId: "sp-someone-else",
        bill: 500,
        joinDate: new Date("2026-01-01"),
        connStatus: ConnectionStatus.ACTIVE,
        sourceLeadId: "lead-other",
      },
    ]);

    const result = await convertLeadToCustomerIfWon(db, WON_LEAD, TODAY);

    expect(result).toEqual({ created: false, reason: "existing-duplicate" });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe("customer-existing");
  });

  it("the duplicate check is global — a different salesPersonId on the existing row still blocks creation", async () => {
    const { db, rows } = fakeDb([
      {
        id: "customer-existing",
        name: WON_LEAD.name,
        phone: WON_LEAD.phone,
        area: null,
        package: null,
        connectionType: ConnectionType.HOME,
        salesPersonId: "sp-completely-different",
        bill: 0,
        joinDate: TODAY,
        connStatus: ConnectionStatus.ACTIVE,
        sourceLeadId: "lead-other",
      },
    ]);

    const result = await convertLeadToCustomerIfWon(db, WON_LEAD, TODAY);

    expect(result.created).toBe(false);
    expect(rows).toHaveLength(1);
  });
});

describe("convertLeadToCustomerIfWon — concurrent double-mark-as-won race", () => {
  /**
   * Simulates two concurrent "mark this same lead Won" requests racing each
   * other by invoking `convertLeadToCustomerIfWon` twice via `Promise.all`
   * against one shared `fakeDb()` instance, rather than needing a real
   * concurrent-transaction test against Postgres (impractical to set up
   * reliably in this environment/CI). Both `findFirst`/`create` on the fake
   * are ordinary `async` functions with no internal `await` of their own —
   * that's enough: `Promise.all` invokes both calls' function bodies
   * synchronously up to their *first* `await` before either one resumes
   * (each `await` always yields at least one microtask tick, even against
   * an immediately-resolved promise), so both calls' `findFirst` checks are
   * guaranteed to run — and see "no existing Customer" — before either
   * one's `create` runs. That reproduces the same interleaving a genuine
   * two-transaction race against Postgres would produce, deterministically,
   * under Vitest's single-threaded event loop.
   *
   * The fake's `create` then enforces `sourceLeadId` uniqueness exactly
   * like the real `Customer.sourceLeadId @unique` column would: the first
   * `create` to actually run wins, and the second throws the same P2002
   * shape a real unique-constraint violation would, which
   * `convertLeadToCustomerIfWon` catches and reports as a lost race rather
   * than a hard error.
   */
  it("only ever produces one Customer row for the same lead, no matter which call wins", async () => {
    const { db, rows } = fakeDb();

    const [resultA, resultB] = await Promise.all([
      convertLeadToCustomerIfWon(db, WON_LEAD, TODAY),
      convertLeadToCustomerIfWon(db, WON_LEAD, TODAY),
    ]);

    // Exactly one Customer row, regardless of interleaving order.
    expect(rows).toHaveLength(1);
    expect(rows[0].sourceLeadId).toBe("lead-1");

    // Exactly one of the two calls actually created it; the other lost the
    // race — and, crucially, neither call threw: the "loser" still resolves
    // normally instead of surfacing a raw database error.
    const outcomes = [resultA, resultB];
    expect(outcomes.filter((r) => r.created)).toHaveLength(1);
    expect(outcomes.filter((r) => !r.created)).toHaveLength(1);
    const loser = outcomes.find((r) => !r.created);
    expect(loser).toEqual({ created: false, reason: "lost-race" });
  });

  it("a third call after the race has settled correctly sees the winner's row as an existing duplicate", async () => {
    const { db, rows } = fakeDb();

    await Promise.all([
      convertLeadToCustomerIfWon(db, WON_LEAD, TODAY),
      convertLeadToCustomerIfWon(db, WON_LEAD, TODAY),
    ]);

    const thirdResult = await convertLeadToCustomerIfWon(db, WON_LEAD, TODAY);

    expect(thirdResult).toEqual({ created: false, reason: "existing-duplicate" });
    expect(rows).toHaveLength(1);
  });
});

describe("convertLeadToCustomerIfWon — concurrent cross-lead race (two different Leads, same name+phone)", () => {
  /**
   * The scenario the `sourceLeadId`-uniqueness mechanism alone does *not*
   * close: two *different* Lead records (different ids — e.g. a duplicate
   * lead entry, or two salespeople independently logging the same
   * real-world customer) that happen to share the same `name`+`phone`,
   * both marked Won at the same time. Each conversion's `create` carries a
   * *different* `sourceLeadId`, so the `sourceLeadId @unique` constraint
   * alone would let both inserts through — it's the compound
   * `@@unique([name, phone])` constraint on `Customer`
   * (`prisma/schema.prisma`) that actually closes this one, via the same
   * `isUniqueNamePhoneViolation` P2002 catch this module already has for
   * `isUniqueSourceLeadIdViolation`.
   *
   * Uses the same `Promise.all`-against-a-shared-fake technique as the
   * "concurrent double-mark-as-won" test above — both calls' `findFirst`
   * checks are guaranteed (by JS's microtask scheduling, see that test's
   * comment) to run before either `create` does, so both see "no existing
   * Customer" and both attempt to insert; the fake's `create` then
   * enforces `(name, phone)` uniqueness exactly like Postgres would.
   */
  it("two different Leads with the same name+phone still only ever produce one Customer", async () => {
    const { db, rows } = fakeDb();

    const leadA: LeadForConversion = { ...WON_LEAD, id: "lead-A", salesPersonId: "sp-agent-a" };
    const leadB: LeadForConversion = { ...WON_LEAD, id: "lead-B", salesPersonId: "sp-agent-b" };

    const [resultA, resultB] = await Promise.all([
      convertLeadToCustomerIfWon(db, leadA, TODAY),
      convertLeadToCustomerIfWon(db, leadB, TODAY),
    ]);

    // Exactly one Customer row, no matter which lead's conversion won.
    expect(rows).toHaveLength(1);
    expect(["lead-A", "lead-B"]).toContain(rows[0].sourceLeadId);

    // Neither call threw — the loser resolves normally as a lost race,
    // same contract as the same-lead race above.
    const outcomes = [resultA, resultB];
    expect(outcomes.filter((r) => r.created)).toHaveLength(1);
    const loser = outcomes.find((r) => !r.created);
    expect(loser).toEqual({ created: false, reason: "lost-race" });
  });
});
