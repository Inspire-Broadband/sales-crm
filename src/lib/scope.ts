import { cache } from "react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { Feature } from "@/generated/prisma/enums";

/**
 * A single Permission row as loaded onto a `UserContext` — one row per
 * `Feature` (see prisma/seed-data.ts: every role always has exactly 10 of
 * these, one per Feature value, never a missing row).
 */
export interface PermissionFlags {
  view: boolean;
  read: boolean;
  write: boolean;
  delete: boolean;
}

export interface UserContextPermission extends PermissionFlags {
  feature: Feature;
}

/**
 * The fully-loaded, request-fresh view of "who is making this request and
 * what can they do", passed into `getScopedWhere` (this module) and
 * `hasPermission`/`requirePermission` (`@/lib/permissions`).
 *
 * Deliberately carries the *entire* permission matrix for the user's role
 * (not just a single feature/action) so a single `getCurrentUserContext()`
 * call at the top of a Server Component/Route Handler/Server Action can
 * back any number of `hasPermission` checks without further DB round trips.
 */
export interface UserContext {
  userId: string;
  linkedSalesPersonId: string | null;
  role: {
    id: string;
    name: string;
    permissions: UserContextPermission[];
  };
}

/**
 * The subset of a NextAuth `Session` `getCurrentUserContext` actually reads
 * — just enough to look up the `User` row. Kept intentionally narrow (not
 * `import type { Session } from "next-auth"`) so a test can hand in a
 * plain object instead of a real NextAuth session.
 */
export type CurrentSession = { user: { userId: string } } | null | undefined;

/** Injectable "get the current session" dependency. Defaults to `auth()`. */
export type SessionGetter = () => Promise<CurrentSession>;

/** The exact row shape `getCurrentUserContext` needs back from the `User` lookup. */
export interface UserContextRow {
  id: string;
  linkedSalesPersonId: string | null;
  role: {
    id: string;
    name: string;
    permissions: UserContextPermission[];
  };
}

/**
 * The subset of the Prisma client `getCurrentUserContext` needs, so tests
 * can pass a stub instead of a real database connection — same pattern as
 * `CredentialsUserLookup` in `src/lib/auth/credentials.ts`. The `select`
 * (role + full permission matrix) is baked into `defaultUserLookup` below
 * rather than exposed here, so the interface only has to describe the
 * lookup key and the resulting row shape.
 */
export interface UserContextUserLookup {
  user: {
    findUnique: (args: { where: { id: string } }) => Promise<UserContextRow | null>;
  };
}

/** Real session getter: adapts NextAuth's `auth()` down to `CurrentSession`. */
const defaultSessionGetter: SessionGetter = async () => {
  const session = await auth();
  return session?.user ? { user: { userId: session.user.userId } } : null;
};

/** Real user lookup: the actual Postgres query via the shared Prisma client. */
const defaultUserLookup: UserContextUserLookup = {
  user: {
    findUnique: ({ where }) =>
      prisma.user.findUnique({
        where,
        select: {
          id: true,
          linkedSalesPersonId: true,
          role: {
            select: {
              id: true,
              name: true,
              permissions: {
                select: {
                  feature: true,
                  view: true,
                  read: true,
                  write: true,
                  delete: true,
                },
              },
            },
          },
        },
      }),
  },
};

/**
 * Reads the current NextAuth session, then loads the full `User` (role +
 * permission matrix + linkedSalesPersonId) fresh from Postgres.
 *
 * Returns `null` — never throws — when there is no session, or when the
 * session refers to a user that no longer exists (e.g. deleted after the
 * JWT was issued). This mirrors the existing defensive check in
 * `src/app/(protected)/layout.tsx` and pushes the "what do we do about it"
 * decision (redirect? 401 JSON response? 403?) to each caller, since that
 * differs between a page and a Route Handler.
 *
 * Permissions and linkedSalesPersonId are intentionally *not* cached on the
 * JWT (see `src/types/next-auth.d.ts`) — they're re-read from the database
 * on every call so a Role Management edit or a re-linked sales person takes
 * effect on the user's very next request.
 *
 * Wrapped in React's `cache()` so multiple calls during the same
 * request/render pass (e.g. a layout checking permissions and a page
 * needing scoping) share one DB round trip instead of one each. This dedup
 * is scoped to "the current request" via Next.js's per-request memoization
 * context, not to the React Server Component render tree specifically — it
 * applies the same way inside Route Handlers and Server Actions as it does
 * inside Server Components (this is also how `next-auth`'s own `auth()`
 * helper, used elsewhere in this codebase including inside the Route
 * Handler at `src/app/api/auth/[...nextauth]/route.ts`, is implemented).
 * Each incoming request gets its own fresh memoization scope, so there's no
 * risk of one user's context leaking into another request.
 *
 * `sessionGetter`/`userLookup` are optional dependency-injection seams for
 * tests (same pattern as `verifyCredentials`'s `db` parameter in
 * `src/lib/auth/credentials.ts`) — every production call site calls
 * `getCurrentUserContext()` with no arguments and gets the real
 * `auth()`/Prisma-backed behavior. Passing explicit fakes in a test also
 * sidesteps any risk of `cache()` memoizing across unrelated test cases,
 * since each distinct fake is a different cache key.
 */
export const getCurrentUserContext = cache(
  async (
    sessionGetter: SessionGetter = defaultSessionGetter,
    userLookup: UserContextUserLookup = defaultUserLookup,
  ): Promise<UserContext | null> => {
    const session = await sessionGetter();
    if (!session?.user) {
      return null;
    }

    const user = await userLookup.user.findUnique({
      where: { id: session.user.userId },
    });

    if (!user) {
      return null;
    }

    return {
      userId: user.id,
      linkedSalesPersonId: user.linkedSalesPersonId,
      role: user.role,
    };
  },
);

/**
 * The Prisma `where`-clause fragment for row-level scoping by sales person.
 * Server-side analog of the prototype's `scopedLeads()`/`scopedCustomers()`/
 * `scopedSalesPeople()` client-side array filters.
 *
 * - Unlinked users (Admin/Manager — `linkedSalesPersonId` is `null`) get
 *   `{}`, i.e. no extra filter: they see every row.
 * - A linked Sales Agent gets `{ salesPersonId: ctx.linkedSalesPersonId }`,
 *   spread into a Lead/Customer/SalesPerson `where` clause to restrict the
 *   query to their own rows.
 *
 * Pure and synchronous — takes an already-loaded `UserContext`, does no I/O
 * of its own.
 */
export function getScopedWhere(ctx: UserContext): { salesPersonId?: string } {
  return ctx.linkedSalesPersonId ? { salesPersonId: ctx.linkedSalesPersonId } : {};
}
