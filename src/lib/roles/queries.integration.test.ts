// `src/lib/prisma.ts` reads `process.env.DATABASE_URL` directly and Vitest,
// unlike Next.js dev/build, doesn't load `.env` on its own — mirrors
// `src/lib/scope.integration.test.ts`'s same import for the same reason.
import "dotenv/config";
import { afterEach, describe, expect, it } from "vitest";
import { Feature } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { ALL_FEATURES } from "../../../prisma/seed-data";
import { createRoleWithAllOff, deleteRole, updateRolePermissions } from "./queries";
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
