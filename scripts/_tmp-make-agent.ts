import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
async function main() {
  const role = await prisma.role.findFirstOrThrow({ where: { name: "Sales Agent" } });
  const sp = await prisma.salesPerson.findFirstOrThrow();
  const hash = await bcrypt.hash("agent123", 10);
  const user = await prisma.user.upsert({
    where: { username: "agent" },
    update: { roleId: role.id, linkedSalesPersonId: sp.id, passwordHash: hash, mustChangePassword: false },
    create: { name: "Test Agent", username: "agent", passwordHash: hash, roleId: role.id, linkedSalesPersonId: sp.id, mustChangePassword: false },
  });
  console.log("agent user:", user.username, "linked to", sp.name);
}
main().finally(() => prisma.$disconnect());
