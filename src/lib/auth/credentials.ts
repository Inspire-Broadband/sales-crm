import bcrypt from "bcryptjs";
import { prisma as defaultPrisma } from "@/lib/prisma";

/**
 * The subset of the Prisma client `verifyCredentials` needs, so tests can
 * pass a stub instead of a real database connection.
 */
export interface CredentialsUserLookup {
  user: {
    findUnique: (args: { where: { username: string } }) => Promise<{
      id: string;
      passwordHash: string;
      roleId: string;
      linkedSalesPersonId: string | null;
    } | null>;
  };
}

export interface AuthorizedUser {
  id: string;
  roleId: string;
  linkedSalesPersonId: string | null;
}

/**
 * bcrypt hash of a random, never-used value (cost factor 10, matching
 * `prisma/seed.ts`'s BCRYPT_SALT_ROUNDS). `verifyCredentials` runs
 * `bcrypt.compare` against this when the username doesn't exist, so a
 * lookup miss takes roughly the same amount of time as a wrong-password
 * lookup hit — this avoids leaking whether a username exists via response
 * timing on top of the (already generic) error message.
 */
const DUMMY_PASSWORD_HASH = "$2b$10$qChkpjhmmdlpxMfHQNPdeOHJMMvFfDMPGZP23uTaUcSNFTsnGWMlK";

/**
 * Looks up a `User` by username and checks `password` against their stored
 * `passwordHash`. Returns the fields needed for the session on success, or
 * `null` on *any* failure (no such user, wrong password) — callers must
 * treat both cases identically and never surface which one occurred.
 *
 * Pure of any NextAuth/request context so it's directly unit-testable; the
 * Credentials provider's `authorize()` is a thin wrapper around this.
 */
export async function verifyCredentials(
  input: { username: unknown; password: unknown },
  db: CredentialsUserLookup = defaultPrisma,
): Promise<AuthorizedUser | null> {
  const { username, password } = input;

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.length === 0 ||
    password.length === 0
  ) {
    return null;
  }

  const user = await db.user.findUnique({ where: { username } });

  if (!user) {
    // Burn roughly the same amount of time as a real comparison would.
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    return null;
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    return null;
  }

  return {
    id: user.id,
    roleId: user.roleId,
    linkedSalesPersonId: user.linkedSalesPersonId,
  };
}
