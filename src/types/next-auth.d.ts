/**
 * Module augmentation for NextAuth's `Session`, `User`, and `JWT` shapes.
 *
 * Deliberately minimal: the session/token carry only `userId`, `roleId`,
 * and `linkedSalesPersonId` — no role name, no permission booleans, no
 * `mustChangePassword`. Permission checks (Task 5+) and the
 * mustChangePassword gate both re-read current state from the database on
 * every request instead of trusting anything cached in the token, so a
 * Role Management edit or an admin-forced password reset takes effect
 * immediately rather than only at the user's next login.
 */
import type { AuthorizedUser } from "@/lib/auth/credentials";

declare module "next-auth" {
  interface Session {
    user: {
      userId: string;
      roleId: string;
      linkedSalesPersonId: string | null;
    };
  }

  // The object `authorize()` returns, before it's narrowed down to the
  // JWT's `userId`/`roleId`/`linkedSalesPersonId` fields in the `jwt`
  // callback. NextAuth requires an `id` field on `User`.
  interface User extends AuthorizedUser {
    id: string;
  }
}

// `next-auth/jwt`'s .d.ts only does `export * from "@auth/core/jwt"` — it
// doesn't declare `JWT` itself, so augmenting "next-auth/jwt" doesn't merge
// into the interface NextAuth's own callback signatures actually use. The
// real declaration lives in `@auth/core/jwt`, so that's what has to be
// augmented (augmenting "next-auth/jwt" too is harmless belt-and-braces
// for anyone importing the type from there directly).
declare module "@auth/core/jwt" {
  interface JWT {
    userId: string;
    roleId: string;
    linkedSalesPersonId: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId: string;
    roleId: string;
    linkedSalesPersonId: string | null;
  }
}
