// `src/lib/prisma.ts` reads `process.env.DATABASE_URL` directly and Vitest,
// unlike Next.js dev/build, doesn't load `.env` on its own — mirrors
// `src/lib/scope.integration.test.ts`'s same import for the same reason.
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { Feature } from "../src/generated/prisma/enums";
import { prisma } from "../src/lib/prisma";
import { ROLE_NAMES } from "./seed-data";
import { prisma as seedPrisma, seedRolesAndPermissions } from "./seed";

// Importing `./seed` constructs its own module-scoped `PrismaClient`
// (separate from `../src/lib/prisma`'s app singleton, since `seed.ts` runs
// outside the Next.js app and can't rely on that singleton's `globalThis`
// caching). Nothing in this test file ever calls the real seed entry point
// (`prisma/seed-entry.ts`) that normally `$disconnect()`s it, so without
// this the test run leaks one `pg` connection pool per invocation.
afterAll(async () => {
  await seedPrisma.$disconnect();
});

/**
 * Final-review Critical finding: `docker-entrypoint.sh` runs `prisma db
 * seed` on every container start/restart, and `seedRolesAndPermissions`'s
 * `Permission.upsert` used to `update: flags` — overwriting every existing
 * Permission row back to its seeded default on every re-seed. An operator
 * who edited a role's permissions through the Role Management UI would
 * silently lose that edit on the next restart. The fix changes `update:`
 * to `{}` (fill in only if missing, mirroring `seedAdminUser`'s User
 * upsert), while the `create:` branch still fills in a row for a
 * brand-new Feature that didn't exist when the role was first seeded.
 *
 * These tests call the real `seedRolesAndPermissions` — the exact function
 * the entrypoint runs — against a real Postgres, not a re-implementation
 * of the upsert pattern, so a future regression in the actual shipped code
 * would be caught here. They mutate then restore the seeded Admin role's
 * TEAM permission row so the shared dev database is left as they found it.
 */
describe("seedRolesAndPermissions — re-seed must not overwrite an existing Permission row (Critical finding 1)", () => {
  it("preserves a Role Management edit across a re-seed", async () => {
    const adminRole = await prisma.role.findUniqueOrThrow({
      where: { name: ROLE_NAMES.ADMIN },
    });

    const original = await prisma.permission.findUniqueOrThrow({
      where: { roleId_feature: { roleId: adminRole.id, feature: Feature.TEAM } },
    });

    try {
      // Simulate an operator editing Role Management: flip TEAM's `delete`
      // flag to something that deliberately differs from the seeded
      // default for Admin (which is `true` — see prisma/seed-data.ts's
      // `allTrue()` for Admin), so the assertion below can't pass by
      // accident.
      const edited = await prisma.permission.update({
        where: { roleId_feature: { roleId: adminRole.id, feature: Feature.TEAM } },
        data: { delete: false },
      });
      expect(edited.delete).toBe(false);

      // Re-seed — the exact function docker-entrypoint.sh runs on every
      // container start.
      await seedRolesAndPermissions();

      const afterReseed = await prisma.permission.findUniqueOrThrow({
        where: { roleId_feature: { roleId: adminRole.id, feature: Feature.TEAM } },
      });
      // Before the fix, this would be `true` again (reverted to default).
      expect(afterReseed.delete).toBe(false);
      expect(afterReseed).toMatchObject({
        view: original.view,
        read: original.read,
        write: original.write,
      });
    } finally {
      // Restore exactly what was there before this test ran, regardless of
      // whether the assertions above passed — this is a shared database,
      // not a disposable per-test one.
      await prisma.permission.update({
        where: { roleId_feature: { roleId: adminRole.id, feature: Feature.TEAM } },
        data: {
          view: original.view,
          read: original.read,
          write: original.write,
          delete: original.delete,
        },
      });
    }
  });

  it("still fills in a missing Permission row (e.g. a brand-new Feature added to a pre-existing role)", async () => {
    const adminRole = await prisma.role.findUniqueOrThrow({
      where: { name: ROLE_NAMES.ADMIN },
    });

    const original = await prisma.permission.findUniqueOrThrow({
      where: { roleId_feature: { roleId: adminRole.id, feature: Feature.SEARCH } },
    });

    try {
      await prisma.permission.delete({
        where: { roleId_feature: { roleId: adminRole.id, feature: Feature.SEARCH } },
      });

      await seedRolesAndPermissions();

      const recreated = await prisma.permission.findUnique({
        where: { roleId_feature: { roleId: adminRole.id, feature: Feature.SEARCH } },
      });
      expect(recreated).not.toBeNull();
      expect(recreated).toMatchObject({
        view: original.view,
        read: original.read,
        write: original.write,
        delete: original.delete,
      });
    } finally {
      // Belt-and-braces restore in case the create-branch assertion above
      // ever fails and leaves the row missing.
      const stillThere = await prisma.permission.findUnique({
        where: { roleId_feature: { roleId: adminRole.id, feature: Feature.SEARCH } },
      });
      if (!stillThere) {
        await prisma.permission.create({
          data: {
            roleId: adminRole.id,
            feature: Feature.SEARCH,
            view: original.view,
            read: original.read,
            write: original.write,
            delete: original.delete,
          },
        });
      }
    }
  });
});
