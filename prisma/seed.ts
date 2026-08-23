import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { buildRoleDefinitions, ROLE_NAMES } from "./seed-data";

const ADMIN_SEED_PASSWORD = "admin123";
const BCRYPT_SALT_ROUNDS = 10;

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
/**
 * Exported so `prisma/seed-entry.ts` (the actual `tsx`-invoked entry point
 * — see `prisma.config.ts`'s `seed` command) can `$disconnect()` this
 * client after `main()` finishes. Also picked up by `seed.integration.test.ts`
 * for the same connection lifecycle, via that file's own `afterAll`.
 */
export const prisma = new PrismaClient({ adapter });

/**
 * Exported (alongside `seedAdminUser` below) so `seed.integration.test.ts`
 * can call the exact function `docker-entrypoint.sh` runs on every
 * container start/restart, rather than re-implementing the upsert pattern
 * separately and risking the test drifting from what's actually shipped.
 * Safe to import: this file has no top-level side effects that invoke
 * `main()` — see `prisma/seed-entry.ts` for that.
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

/**
 * `LeadSource` is a required field on `Lead` with no default — a fresh
 * database whose `LeadSource` reference table starts empty (like `Area`/
 * `BoothLocation` legitimately do) would leave the Lead form's Source
 * dropdown with zero options, making it impossible to create a Lead at
 * all. So, unlike Areas/Booths, this reference list gets real starting
 * defaults: the same 8 sources the app shipped with when `LeadSource` was
 * still a fixed enum (see `git log` on `prisma/schema.prisma` for that
 * history) — an admin can rename/remove/add to these freely afterward via
 * Administration → Areas, same as any other reference list.
 *
 * `Package` is optional on both `Lead`/`Customer`, so an empty list there
 * wouldn't block anything — but a handful of sensible starting suggestions
 * (matching the prototype's original suggested sizes) is a nicer
 * out-of-the-box experience than a blank admin panel.
 *
 * Both use `create`-if-missing (via `@unique` + a swallowed P2002, same
 * pattern as `addLeadSource`/`addPackage` in
 * `src/app/(protected)/admin/areas/actions.ts`) rather than an upsert with
 * a real `update:` clause — so re-running this on every container
 * restart never resets a name an admin has since edited, and never
 * resurrects one they deliberately deleted.
 */
const DEFAULT_LEAD_SOURCES = [
  "Facebook",
  "Referral",
  "Walk-in",
  "Phone Call",
  "Website",
  "Visit",
  "Sales Booth",
  "Other",
];

const DEFAULT_PACKAGES = ["20 Mbps", "30 Mbps", "50 Mbps", "100 Mbps", "200 Mbps"];

function isUniqueNameViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function seedReferenceDefaults() {
  for (const name of DEFAULT_LEAD_SOURCES) {
    try {
      await prisma.leadSource.create({ data: { name } });
    } catch (error) {
      if (!isUniqueNameViolation(error)) throw error;
    }
  }
  console.log(`  LeadSource: ${DEFAULT_LEAD_SOURCES.length} default(s) ensured`);

  for (const name of DEFAULT_PACKAGES) {
    try {
      await prisma.package.create({ data: { name } });
    } catch (error) {
      if (!isUniqueNameViolation(error)) throw error;
    }
  }
  console.log(`  Package: ${DEFAULT_PACKAGES.length} default(s) ensured`);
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

/**
 * The actual seed sequence. Exported — not invoked from this file — and
 * run only by `prisma/seed-entry.ts`, the file `prisma.config.ts`'s `seed`
 * command actually points `tsx` at. Keeping this module free of any
 * "am I the main module?" self-detection avoids a real failure mode a
 * prior version of this file had: `import.meta.url === pathToFileURL(
 * process.argv[1]).href` looks robust, but `pathToFileURL` only calls
 * `path.resolve` — it does NOT resolve symlinks — while `import.meta.url`
 * reflects the fully symlink-resolved path Node actually loaded. Any
 * invocation reached through a symlinked path (a dev checkout under a
 * symlinked directory, an npm/tool wrapper symlinking into
 * `node_modules/.bin`, etc.) would silently fail the comparison, skip
 * `main()`, and exit 0 having done nothing — no error, nothing seeded. A
 * separate, side-effect-free entry point removes the need for that
 * detection entirely.
 */
export async function main() {
  console.log("Seeding roles and permissions...");
  await seedRolesAndPermissions();

  console.log("Seeding admin user...");
  await seedAdminUser();

  console.log("Seeding reference-list defaults...");
  await seedReferenceDefaults();

  console.log("Seed complete.");
}
