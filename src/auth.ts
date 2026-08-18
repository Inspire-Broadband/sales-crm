import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCredentials } from "@/lib/auth/credentials";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      authorize: (credentials) =>
        verifyCredentials({
          username: credentials?.username,
          password: credentials?.password,
        }),
    }),
  ],
  callbacks: {
    // Copy only the three approved fields from `authorize()`'s return value
    // onto the token. Nothing else `user` might carry (there is nothing
    // else today, but this stays explicit rather than spreading `user`) is
    // persisted.
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.roleId = user.roleId;
        token.linkedSalesPersonId = user.linkedSalesPersonId;
      }
      return token;
    },
    session({ session, token }) {
      // Auth.js v5 types the callback's `session` param as a strategy-
      // agnostic intersection that includes the database-adapter `user`
      // shape (AdapterUser) alongside our jwt-strategy `Session.user`
      // augmentation, so mutating `session.user` in place doesn't
      // typecheck. Returning a fresh object (matched against the
      // callback's actual `Session | DefaultSession` return type instead
      // of the param's type) sidesteps that.
      return {
        ...session,
        user: {
          userId: token.userId,
          roleId: token.roleId,
          linkedSalesPersonId: token.linkedSalesPersonId,
        },
      };
    },
  },
});
