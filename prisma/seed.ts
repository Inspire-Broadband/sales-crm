import "dotenv/config";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { buildRoleDefinitions, ROLE_NAMES } from "./seed-data";

const ADMIN_SEED_PASSWORD = "admin123";
const BCRYPT_SALT_ROUNDS = 10;

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

/**
 * Exported (alongside `seedAdminUser` below) so `seed.integration.test.ts`
 * can call the exact function `docker-entrypoint.sh` runs on every
 * container start/restart, rather than re-implementing the upsert pattern
 * separately and risking the test drifting from what's actually shipped.
 * Safe to import: the `main()` invocation at the bottom of this file is
 * guarded to only run when this file is executed directly (`tsx
 * prisma/seed.ts`), not merely imported.
 */
export async function seedRolesAndPermissions() {
  const roleDefinitions = buildRoleDefinitions();

  for (const roleDefinition of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { name: roleDefinition.name },
      update: {},
      create: { name: roleDefinition.name },
    });

    for (const [feature, flags] of Object.entries(
      roleDefinition.permissions,
    )) {
      await prisma.permission.upsert({
        where: {
          roleId_feature: {
            roleId: role.id,
            feature: feature as keyof typeof roleDefinition.permissions,
          },
        },
        // Don't clobber a live admin's Role Management edits on re-seed —
        // same "fill in only if missing, never overwrite" rationale as
        // seedAdminUser's User upsert below. Every container restart runs
        // `prisma db seed` (docker-entrypoint.sh); before this fix, `update:
        // flags` reset every Permission row back to its seeded default on
        // every restart, silently reverting any Role Management change an
        // operator had made. The `create:` branch is unaffected — it still
        // fills in a row for a brand-new Feature enum value if one is ever
        // added to a role that predates it.
        update: {},
        create: {
          roleId: role.id,
          feature: feature as keyof typeof roleDefinition.permissions,
          ...flags,
        },
      });
    }

    console.log(
      `  Role "${role.name}": ${Object.keys(roleDefinition.permissions).length} permission rows`,
    );
  }
}

export async function seedAdminUser() {
  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { name: ROLE_NAMES.ADMIN },
  });

  const passwordHash = await bcrypt.hash(
    ADMIN_SEED_PASSWORD,
    BCRYPT_SALT_ROUNDS,
  );

  const user = await prisma.user.upsert({
    where: { username: "admin" },
    // Don't clobber a live admin's password/state on re-seed; only fill in
    // if the row didn't already exist.
    update: {},
    create: {
      name: "Admin",
      username: "admin",
      passwordHash,
      roleId: adminRole.id,
      mustChangePassword: true,
    },
  });

  console.log(`  User "${user.username}" (role: ${ROLE_NAMES.ADMIN})`);
}

async function main() {
  console.log("Seeding roles and permissions...");
  await seedRolesAndPermissions();

  console.log("Seeding admin user...");
  await seedAdminUser();

  console.log("Seed complete.");
}

// Only run the seed script's side effects (and disconnect its own Prisma
// client) when this file is executed directly (`tsx prisma/seed.ts`, which
// is how both `docker-entrypoint.sh` and `npx prisma db seed` invoke it) —
// not when it's merely imported, e.g. by `seed.integration.test.ts` to
// reuse `seedRolesAndPermissions`/`seedAdminUser` against a real database.
// `process.argv[1]` may be relative or missing its `file://` scheme (and,
// on macOS, may traverse a `/tmp` -> `/private/tmp`-style symlink
// differently than `import.meta.url`'s resolved path does) — routing it
// through `pathToFileURL` normalizes both sides the same way before
// comparing, which a plain string-template comparison does not.
const isMainModule =
  !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMainModule) {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
