import { describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { hashPassword } from "./password";

describe("hashPassword", () => {
  it("produces a bcrypt-format hash (starts with $2), never the plaintext", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash).toMatch(/^\$2/);
    expect(hash).not.toBe("correct horse battery staple");
  });

  it("the hash verifies against the original plaintext via bcrypt.compare", async () => {
    const hash = await hashPassword("hunter2");
    await expect(bcrypt.compare("hunter2", hash)).resolves.toBe(true);
    await expect(bcrypt.compare("wrong", hash)).resolves.toBe(false);
  });
});
