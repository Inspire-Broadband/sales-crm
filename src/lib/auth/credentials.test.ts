import { describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { verifyCredentials, type CredentialsUserLookup } from "./credentials";

const PLAINTEXT_PASSWORD = "correct horse battery staple";

type StubUser = Awaited<ReturnType<CredentialsUserLookup["user"]["findUnique"]>>;

function stubDb(user: StubUser): CredentialsUserLookup {
  return {
    user: {
      findUnique: async () => user,
    },
  };
}

describe("bcrypt password hashing round trip", () => {
  it("hashes a password and verifies the same password matches it", async () => {
    const hash = await bcrypt.hash(PLAINTEXT_PASSWORD, 10);
    expect(hash).not.toBe(PLAINTEXT_PASSWORD);
    await expect(bcrypt.compare(PLAINTEXT_PASSWORD, hash)).resolves.toBe(true);
  });

  it("rejects a different password against the same hash", async () => {
    const hash = await bcrypt.hash(PLAINTEXT_PASSWORD, 10);
    await expect(bcrypt.compare("wrong password", hash)).resolves.toBe(false);
  });
});

describe("verifyCredentials", () => {
  it("returns {id, roleId, linkedSalesPersonId} on a correct username/password", async () => {
    const passwordHash = await bcrypt.hash(PLAINTEXT_PASSWORD, 10);
    const db = stubDb({
      id: "user-1",
      passwordHash,
      roleId: "role-1",
      linkedSalesPersonId: null,
    });

    const result = await verifyCredentials({ username: "admin", password: PLAINTEXT_PASSWORD }, db);

    expect(result).toEqual({
      id: "user-1",
      roleId: "role-1",
      linkedSalesPersonId: null,
    });
  });

  it("does not leak passwordHash or any other field on success", async () => {
    const passwordHash = await bcrypt.hash(PLAINTEXT_PASSWORD, 10);
    const db = stubDb({
      id: "user-1",
      passwordHash,
      roleId: "role-1",
      linkedSalesPersonId: "sp-1",
    });

    const result = await verifyCredentials({ username: "admin", password: PLAINTEXT_PASSWORD }, db);

    expect(Object.keys(result!).sort()).toEqual(["id", "linkedSalesPersonId", "roleId"].sort());
  });

  it("returns null (does not throw) for a wrong password", async () => {
    const passwordHash = await bcrypt.hash(PLAINTEXT_PASSWORD, 10);
    const db = stubDb({
      id: "user-1",
      passwordHash,
      roleId: "role-1",
      linkedSalesPersonId: null,
    });

    await expect(
      verifyCredentials({ username: "admin", password: "not-it" }, db),
    ).resolves.toBeNull();
  });

  it("returns null (does not throw) for a nonexistent username", async () => {
    const db = stubDb(null);

    await expect(
      verifyCredentials({ username: "no-such-user", password: PLAINTEXT_PASSWORD }, db),
    ).resolves.toBeNull();
  });

  it("returns null without querying the db for missing/empty/non-string credentials", async () => {
    let dbCalled = false;
    const db: CredentialsUserLookup = {
      user: {
        findUnique: async () => {
          dbCalled = true;
          return null;
        },
      },
    };

    await expect(verifyCredentials({ username: undefined, password: "x" }, db)).resolves.toBeNull();
    await expect(verifyCredentials({ username: "admin", password: "" }, db)).resolves.toBeNull();
    await expect(verifyCredentials({ username: 123, password: "x" }, db)).resolves.toBeNull();

    expect(dbCalled).toBe(false);
  });
});
