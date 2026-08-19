// `src/lib/prisma.ts` reads `process.env.DATABASE_URL` directly and Vitest,
// unlike Next.js dev/build, doesn't load `.env` on its own — mirrors
// `src/lib/scope.integration.test.ts`'s same import for the same reason.
import "dotenv/config";
import { afterEach, describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { ALL_FEATURES } from "../../../prisma/seed-data";
import {
  createRoleWithAllOff,
  deleteRole,
  roleHasFullAccess,
  roleHasPermission,
  updateRolePermissions,
} from "./queries";
import type { RolePermissionsValues } from "@/lib/validation/role";

/** A full, valid 10-row permission payload (matches `rolePermissionsSchema`'s shape) with everything on `LEADS` flipped true. */
function samplePermissionRows(): RolePermissionsValues {
  return ALL_FEATURES.map((feature) => ({
    feature,
    view: feature === Feature.LEADS,
    read: feature === Feature.LEADS,
    write: feature === Feature.LEADS,
    delete: false,
  }));
}

/**
 * Task 10 fix-round coverage: the Role Management grid holds local unsaved
 * edits per role (`role-editor.tsx`), so a role that's been deleted — by
 * this same tab or another admin — in between page load and clicking Save
 * is a real scenario, not just theoretical. Before this fix,
 * `updateRolePermissions` let a P2003 (FK violation on the now-nonexistent
 * `roleId`) propagate straight out of the Server Action as an unhandled
 * rejection. These tests run the real Prisma call against a live database
 * rather than mocking it, since the bug was specifically about what a real
 * FK violation does, not about the function's TypeScript signature.
 */
describe("updateRolePermissions — stale/nonexistent roleId (real Postgres)", () => {
  const createdRoleIds: string[] = [];

  afterEach(async () => {
    // Best-effort cleanup — most tests below already delete their own role
    // as part of the scenario under test, so this is a no-op in the
    // common case, not a duplicate teardown.
    for (const id of createdRoleIds.splice(0)) {
      await prisma.role.deleteMany({ where: { id } });
    }
  });

  it("returns { ok: false, error } — not a throw — for a roleId that never existed", async () => {
    await expect(
      updateRolePermissions("nonexistent-role-id", samplePermissionRows()),
    ).resolves.toEqual({ ok: false, error: expect.any(String) });
  });

  it("the error message is a friendly Bengali string, not a raw Prisma error", async () => {
    const result = await updateRolePermissions("nonexistent-role-id", samplePermissionRows());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Role");
      expect(result.error).not.toMatch(/PrismaClientKnownRequestError|P2003/);
    }
  });

  it("reproduces the exact reported bug: a role deleted after being loaded, then Saved against its stale id", async () => {
    const created = await createRoleWithAllOff("Task10 Fix Verify — Stale Tab Role");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    // Simulates another browser tab (or this same tab, out of sync)
    // deleting the role the still-open Role Management grid has a tab
    // open for.
    const deleted = await deleteRole(created.role.id);
    expect(deleted.ok).toBe(true);
    createdRoleIds.splice(createdRoleIds.indexOf(created.role.id), 1);

    // The stale tab's "Save" click, still holding the now-deleted role's
    // id — must reject cleanly, not 500.
    const saveResult = await updateRolePermissions(created.role.id, samplePermissionRows());
    expect(saveResult).toEqual({ ok: false, error: expect.any(String) });
  });

  it("succeeds normally against a real, still-existing role (positive control)", async () => {
    const created = await createRoleWithAllOff("Task10 Fix Verify — Real Save Role");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    const result = await updateRolePermissions(created.role.id, samplePermissionRows());
    expect(result).toEqual({ ok: true });

    const leadsPermission = await prisma.permission.findUniqueOrThrow({
      where: { roleId_feature: { roleId: created.role.id, feature: Feature.LEADS } },
    });
    expect(leadsPermission).toMatchObject({ view: true, read: true, write: true, delete: false });
  });
});

/**
 * Final-review Important finding 5 (first half): `updateUserAction`
 * (`app/(protected)/admin/users/actions.ts`) uses this to check the
 * *target* role's real, current `ADMIN_USERS.write` permission — from a
 * live Postgres read, not the caller's own possibly-stale `UserContext`
 * snapshot — before letting an admin reassign their own account to it.
 */
describe("roleHasPermission (real Postgres)", () => {
  const createdRoleIds: string[] = [];

  afterEach(async () => {
    for (const id of createdRoleIds.splice(0)) {
      await prisma.role.deleteMany({ where: { id } });
    }
  });

  it("is true when the role's row for that feature grants the action", async () => {
    const created = await createRoleWithAllOff("Finding-5 Test — Grants ADMIN_USERS write");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    await prisma.permission.update({
      where: { roleId_feature: { roleId: created.role.id, feature: Feature.ADMIN_USERS } },
      data: { write: true },
    });

    expect(await roleHasPermission(created.role.id, Feature.ADMIN_USERS, "write")).toBe(true);
  });

  it("is false when the role's row for that feature denies the action — a brand-new '+ নতুন Role' starts all-off, so this is the default", async () => {
    const created = await createRoleWithAllOff("Finding-5 Test — All-off role");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    expect(await roleHasPermission(created.role.id, Feature.ADMIN_USERS, "write")).toBe(false);
  });

  it("is false (not a throw) for a roleId that doesn't exist — same fail-closed contract as a missing Permission row", async () => {
    expect(await roleHasPermission("nonexistent-role-id", Feature.ADMIN_USERS, "write")).toBe(
      false,
    );
  });
});

/**
 * Final-review re-review finding: `updateUserAction`'s self-lockout guard
 * (`app/(protected)/admin/users/actions.ts`) used to check only
 * `ADMIN_USERS.write` on the target role before letting an admin reassign
 * their own account to it — but `/admin/users` (`admin/users/page.tsx`)
 * gates the whole page on the VIEW permission, so a role with `write` but
 * not `view` passed the old guard while still locking the admin out of the
 * page entirely. `roleHasFullAccess` requires both, against a real
 * Postgres read (not the caller's possibly-stale `UserContext` snapshot).
 */
describe("roleHasFullAccess (real Postgres)", () => {
  const createdRoleIds: string[] = [];

  afterEach(async () => {
    for (const id of createdRoleIds.splice(0)) {
      await prisma.role.deleteMany({ where: { id } });
    }
  });

  it("is true when the role grants both view and write", async () => {
    const created = await createRoleWithAllOff("Roles Fix Test — Full ADMIN_USERS access");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    await prisma.permission.update({
      where: { roleId_feature: { roleId: created.role.id, feature: Feature.ADMIN_USERS } },
      data: { view: true, write: true },
    });

    expect(await roleHasFullAccess(created.role.id, Feature.ADMIN_USERS)).toBe(true);
  });

  it("is false when the role grants write but not view — the exact shape the prior write-only guard missed", async () => {
    const created = await createRoleWithAllOff("Roles Fix Test — Write only, no view");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    await prisma.permission.update({
      where: { roleId_feature: { roleId: created.role.id, feature: Feature.ADMIN_USERS } },
      data: { view: false, write: true },
    });

    expect(await roleHasFullAccess(created.role.id, Feature.ADMIN_USERS)).toBe(false);
  });

  it("is false when the role grants view but not write", async () => {
    const created = await createRoleWithAllOff("Roles Fix Test — View only, no write");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    await prisma.permission.update({
      where: { roleId_feature: { roleId: created.role.id, feature: Feature.ADMIN_USERS } },
      data: { view: true, write: false },
    });

    expect(await roleHasFullAccess(created.role.id, Feature.ADMIN_USERS)).toBe(false);
  });

  it("is false when a brand-new '+ নতুন Role' (all-off) is checked", async () => {
    const created = await createRoleWithAllOff("Roles Fix Test — All-off role");
    if (!created.ok) throw new Error("setup failed: " + created.error);
    createdRoleIds.push(created.role.id);

    expect(await roleHasFullAccess(created.role.id, Feature.ADMIN_USERS)).toBe(false);
  });
});
