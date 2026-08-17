import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { buildRoleDefinitions, ROLE_NAMES } from "./seed-data";

const ADMIN_SEED_PASSWORD = "admin123";
const BCRYPT_SALT_ROUNDS = 10;

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function seedRolesAndPermissions() {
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
        update: flags,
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

async function seedAdminUser() {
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

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
