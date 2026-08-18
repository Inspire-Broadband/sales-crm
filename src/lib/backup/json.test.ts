import { describe, expect, it } from "vitest";
import {
  ConnectionStatus,
  ConnectionType,
  Feature,
  LeadSource,
  LeadStatus,
} from "@/generated/prisma/enums";
import { exportFullBackup, restoreFromBackup, type BackupDb } from "./json";

/**
 * Round-trip test for `exportFullBackup`/`restoreFromBackup` (Task 12,
 * item 5). Runs entirely against an in-memory fake `BackupDb`, never the
 * real Postgres database — `restoreFromBackup`'s job is to DELETE EVERY
 * ROW IN EVERY TABLE before reloading, so pointing this test at the real
 * (shared, dev-seeded) database this repo's other integration tests run
 * against would be actively destructive. See `json.ts`'s `BackupDb` doc
 * comment for the full reasoning; this is the same "small fixture, wipe,
 * restore, assert" flow the task brief asks for, just backed by a fake
 * store instead of a real one.
 */

const NOW = new Date("2026-08-01T00:00:00.000Z");
const REAL_SECRET_HASH = "REAL_SECRET_BCRYPT_HASH_DO_NOT_LEAK";

function fakeModel<Row extends Record<string, unknown>>() {
  let rows: Row[] = [];
  return {
    seed(initial: Row[]) {
      rows = initial.map((row) => ({ ...row }));
    },
    all(): Row[] {
      return rows.map((row) => ({ ...row }));
    },
    api: {
      findMany: async (args?: { select?: Record<string, true> }) => {
        if (args?.select) {
          const keys = Object.keys(args.select);
          return rows.map((row) => Object.fromEntries(keys.map((key) => [key, row[key]])) as Row);
        }
        return rows.map((row) => ({ ...row }));
      },
      deleteMany: async () => {
        rows = [];
      },
      createMany: async ({ data }: { data: Row[] }) => {
        rows.push(...data.map((row) => ({ ...row })));
      },
    },
  };
}

function createFakeBackupDb() {
  const role = fakeModel<Record<string, unknown>>();
  const permission = fakeModel<Record<string, unknown>>();
  const area = fakeModel<Record<string, unknown>>();
  const boothLocation = fakeModel<Record<string, unknown>>();
  const salesPerson = fakeModel<Record<string, unknown>>();
  const salesTarget = fakeModel<Record<string, unknown>>();
  const lead = fakeModel<Record<string, unknown>>();
  const followUpEvent = fakeModel<Record<string, unknown>>();
  const customer = fakeModel<Record<string, unknown>>();
  const user = fakeModel<Record<string, unknown>>();

  const models = {
    role,
    permission,
    area,
    boothLocation,
    salesPerson,
    salesTarget,
    lead,
    followUpEvent,
    customer,
    user,
  };

  const db = {
    role: role.api,
    permission: permission.api,
    area: area.api,
    boothLocation: boothLocation.api,
    salesPerson: salesPerson.api,
    salesTarget: salesTarget.api,
    lead: lead.api,
    followUpEvent: followUpEvent.api,
    customer: customer.api,
    user: user.api,
  } as unknown as BackupDb;

  // Assigned after `db` is fully built (rather than inline in the object
  // literal above), so the self-reference — `$transaction` closes over
  // the same `db` it's a property of — doesn't need a `let` + definite-
  // assignment dance, which trips `prefer-const`. The fake has no real
  // transactional isolation (nothing here needs it — every model already
  // mutates in-process arrays) — it just runs `fn` against this same fake
  // `db`.
  db.$transaction = (async (fn: (tx: BackupDb) => Promise<unknown>) =>
    fn(db)) as BackupDb["$transaction"];

  return { db, models };
}

function seedFixture(models: ReturnType<typeof createFakeBackupDb>["models"]) {
  models.role.seed([{ id: "role-admin", name: "Admin", createdAt: NOW }]);
  models.permission.seed([
    {
      id: "perm-1",
      roleId: "role-admin",
      feature: Feature.LEADS,
      view: true,
      read: true,
      write: true,
      delete: true,
    },
  ]);
  models.area.seed([{ id: "area-1", name: "Gulshan" }]);
  models.boothLocation.seed([{ id: "booth-1", name: "Booth A" }]);
  models.salesPerson.seed([{ id: "sp-1", name: "Rahim", phone: "01711111111", createdAt: NOW }]);
  models.salesTarget.seed([
    { id: "target-1", salesPersonId: "sp-1", month: "2026-08", targetAmount: 100000 },
  ]);
  models.lead.seed([
    {
      id: "lead-1",
      name: "Karim",
      phone: "01712345678",
      area: "Gulshan",
      package: "20 Mbps",
      source: LeadSource.WALK_IN,
      boothLocation: null,
      connectionType: ConnectionType.HOME,
      salesPersonId: "sp-1",
      status: LeadStatus.WON,
      followUpDate: null,
      calledOn: null,
      value: 1500,
      entryDate: NOW,
      notes: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ]);
  models.followUpEvent.seed([{ id: "fu-1", leadId: "lead-1", date: NOW, setOn: NOW, note: "called" }]);
  models.customer.seed([
    {
      id: "cust-1",
      name: "Karim",
      phone: "01712345678",
      area: "Gulshan",
      package: "20 Mbps",
      connectionType: ConnectionType.HOME,
      bill: 1200,
      salesPersonId: "sp-1",
      joinDate: NOW,
      connStatus: ConnectionStatus.ACTIVE,
      notes: null,
      sourceLeadId: "lead-1",
      createdAt: NOW,
      updatedAt: NOW,
    },
  ]);
  models.user.seed([
    {
      id: "user-1",
      name: "Admin User",
      username: "admin",
      passwordHash: REAL_SECRET_HASH,
      roleId: "role-admin",
      linkedSalesPersonId: null,
      mustChangePassword: false,
      createdAt: NOW,
    },
  ]);
}

/** Round-trips a value through JSON.stringify/parse, exactly like a real download+re-upload would. */
function throughJson(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

describe("exportFullBackup / restoreFromBackup round trip", () => {
  it("restores every table with ids preserved, and cross-table foreign keys still resolving correctly", async () => {
    const { db, models } = createFakeBackupDb();
    seedFixture(models);

    const backup = await exportFullBackup(db);
    const result = await restoreFromBackup(throughJson(backup), db);

    expect(result).toEqual({ ok: true });

    expect(models.role.all()).toEqual([{ id: "role-admin", name: "Admin", createdAt: NOW }]);
    expect(models.permission.all()).toEqual([
      { id: "perm-1", roleId: "role-admin", feature: Feature.LEADS, view: true, read: true, write: true, delete: true },
    ]);
    expect(models.area.all()).toEqual([{ id: "area-1", name: "Gulshan" }]);
    expect(models.boothLocation.all()).toEqual([{ id: "booth-1", name: "Booth A" }]);
    expect(models.salesPerson.all()).toEqual([
      { id: "sp-1", name: "Rahim", phone: "01711111111", createdAt: NOW },
    ]);
    expect(models.salesTarget.all()).toEqual([
      { id: "target-1", salesPersonId: "sp-1", month: "2026-08", targetAmount: 100000 },
    ]);

    const restoredLeads = models.lead.all();
    expect(restoredLeads).toHaveLength(1);
    expect(restoredLeads[0]).toMatchObject({
      id: "lead-1",
      name: "Karim",
      phone: "01712345678",
      salesPersonId: "sp-1",
      status: LeadStatus.WON,
      value: 1500,
      entryDate: NOW,
    });

    expect(models.followUpEvent.all()).toEqual([
      { id: "fu-1", leadId: "lead-1", date: NOW, setOn: NOW, note: "called" },
    ]);

    const restoredCustomers = models.customer.all();
    expect(restoredCustomers).toHaveLength(1);
    expect(restoredCustomers[0]).toMatchObject({
      id: "cust-1",
      sourceLeadId: "lead-1",
      salesPersonId: "sp-1",
    });

    // The whole point of preserving (not regenerating) ids: every foreign
    // key in the restored data still points at the SAME row it did before
    // the round trip — no remapping table needed.
    const restoredSalesPerson = models.salesPerson.all()[0];
    expect(restoredLeads[0].salesPersonId).toBe(restoredSalesPerson.id);
    expect(restoredCustomers[0].salesPersonId).toBe(restoredSalesPerson.id);
    expect(restoredCustomers[0].sourceLeadId).toBe(restoredLeads[0].id);
  });

  it("never includes passwordHash in the exported document, and restores a fresh unusable placeholder + forces mustChangePassword", async () => {
    const { db, models } = createFakeBackupDb();
    seedFixture(models);

    const backup = await exportFullBackup(db);
    expect(JSON.stringify(backup)).not.toContain(REAL_SECRET_HASH);
    expect((backup.users[0] as Record<string, unknown>).passwordHash).toBeUndefined();

    await restoreFromBackup(throughJson(backup), db);

    const restoredUsers = models.user.all();
    expect(restoredUsers).toHaveLength(1);
    expect(restoredUsers[0]).toMatchObject({ id: "user-1", username: "admin", mustChangePassword: true });
    expect(restoredUsers[0].passwordHash).not.toBe(REAL_SECRET_HASH);
    expect(typeof restoredUsers[0].passwordHash).toBe("string");
    expect((restoredUsers[0].passwordHash as string).length).toBeGreaterThan(0);
  });

  it("rejects a malformed backup document BEFORE touching the database — no partial apply", async () => {
    const { db, models } = createFakeBackupDb();
    seedFixture(models);

    const before = {
      role: models.role.all(),
      lead: models.lead.all(),
      customer: models.customer.all(),
      user: models.user.all(),
    };

    const malformed = { version: 1, exportedAt: new Date().toISOString(), roles: "not-an-array" };
    const result = await restoreFromBackup(malformed, db);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Invalid backup file");
    }

    // Every table still holds exactly what it held before the rejected
    // restore — proof the delete-then-reload transaction never started.
    expect(models.role.all()).toEqual(before.role);
    expect(models.lead.all()).toEqual(before.lead);
    expect(models.customer.all()).toEqual(before.customer);
    expect(models.user.all()).toEqual(before.user);
  });

  it("rejects a backup with an unrecognized version number", async () => {
    const { db } = createFakeBackupDb();
    const result = await restoreFromBackup(
      {
        version: 999,
        exportedAt: new Date().toISOString(),
        roles: [],
        permissions: [],
        areas: [],
        boothLocations: [],
        salesPeople: [],
        salesTargets: [],
        leads: [],
        followUpEvents: [],
        customers: [],
        users: [],
      },
      db,
    );
    expect(result.ok).toBe(false);
  });

  it("rejects non-object input outright (e.g. a plain string upload)", async () => {
    const { db } = createFakeBackupDb();
    const result = await restoreFromBackup("not a backup document at all", db);
    expect(result.ok).toBe(false);
  });

  it("catches a DB-level failure inside the transaction (e.g. a Postgres FK violation Zod's per-table shape check can't see) and reports it cleanly, instead of throwing out of the Route Handler", async () => {
    const { db, models } = createFakeBackupDb();
    seedFixture(models);

    // `fullBackupSchema` validates each table's shape/types, but not
    // cross-table referential integrity — a schema-valid document with a
    // `Customer.sourceLeadId` pointing at a Lead id that doesn't actually
    // exist in the same document's `leads` array would only be caught by
    // Postgres's real FK constraint once `customer.createMany` actually
    // runs. Simulated here by making the fake's `customer.createMany`
    // throw, the same way a rejected FK constraint would surface from a
    // real `tx.customer.createMany` call.
    const originalCreateMany = models.customer.api.createMany;
    models.customer.api.createMany = async () => {
      throw new Error('insert or update on table "Customer" violates foreign key constraint');
    };

    const backup = await exportFullBackup(db);
    const result = await restoreFromBackup(throughJson(backup), db);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Restore failed and was rolled back");
      expect(result.error).toContain("foreign key constraint");
    }

    models.customer.api.createMany = originalCreateMany;
  });
});
