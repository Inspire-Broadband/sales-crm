import bcrypt from "bcryptjs";

/**
 * Cost factor for `bcrypt.hash` — matches `prisma/seed.ts`'s
 * `BCRYPT_SALT_ROUNDS` exactly, so a User created through the Admin Users
 * UI (Task 10) hashes its password the same way the seeded admin user's
 * `passwordHash` was produced. `verifyCredentials`
 * (`@/lib/auth/credentials.ts`, Task 4) only ever compares against a hash —
 * it has no hashing counterpart of its own — so this is the first shared
 * *hashing* utility in the app, not a second one competing with an
 * existing one.
 */
const BCRYPT_SALT_ROUNDS = 10;

/** Hashes a plaintext password for storage in `User.passwordHash`. Never log/return the input. */
export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, BCRYPT_SALT_ROUNDS);
}
