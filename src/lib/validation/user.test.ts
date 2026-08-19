import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, passwordSchema, updateUserSchema } from "./user";

/**
 * Final-review Important finding 6: `passwordSchema` is the one
 * password-strength rule this app enforces, shared by `createUserSchema`/
 * `updateUserSchema` (below) and `src/app/change-password/actions.ts`'s
 * forced change-password screen. Before the fix, `change-password/actions.ts`
 * had its own hand-rolled "non-empty" check instead of this schema, so the
 * very first thing a freshly seeded admin could do post-login was set a
 * one-character password.
 */
describe("passwordSchema", () => {
  it(`rejects a password shorter than ${MIN_PASSWORD_LENGTH} characters — the exact gap a freshly seeded admin's change-password screen used to allow`, () => {
    const result = passwordSchema.safeParse("a");
    expect(result.success).toBe(false);
  });

  it(`rejects a password exactly one character short of the minimum`, () => {
    const result = passwordSchema.safeParse("a".repeat(MIN_PASSWORD_LENGTH - 1));
    expect(result.success).toBe(false);
  });

  it("accepts a password exactly at the minimum length", () => {
    const result = passwordSchema.safeParse("a".repeat(MIN_PASSWORD_LENGTH));
    expect(result.success).toBe(true);
  });

  it("accepts a longer password", () => {
    const result = passwordSchema.safeParse("correct horse battery staple");
    expect(result.success).toBe(true);
  });
});

describe("updateUserSchema — password (reuses passwordSchema when provided)", () => {
  const base = { name: "Admin", username: "admin", roleId: "role-1" };

  it("still rejects a too-short password when one is provided", () => {
    const result = updateUserSchema.safeParse({ ...base, password: "a" });
    expect(result.success).toBe(false);
  });

  it("still treats a blank password as 'leave unchanged' (optional, not required)", () => {
    const result = updateUserSchema.safeParse({ ...base, password: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.password).toBeUndefined();
    }
  });

  it("accepts a valid new password", () => {
    const result = updateUserSchema.safeParse({ ...base, password: "newpass123" });
    expect(result.success).toBe(true);
  });
});
