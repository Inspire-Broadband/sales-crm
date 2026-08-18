"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export interface LoginFormState {
  error: string | null;
}

/** Identical message whether the username doesn't exist or the password is wrong. */
const GENERIC_LOGIN_ERROR = "ভুল Username অথবা Password";

/** Only ever redirect within this app, never to an attacker-supplied host. */
function sanitizeCallbackUrl(raw: FormDataEntryValue | null): string {
  if (typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return "/";
}

export async function loginAction(
  _prevState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const username = formData.get("username");
  const password = formData.get("password");
  const redirectTo = sanitizeCallbackUrl(formData.get("callbackUrl"));

  try {
    await signIn("credentials", { username, password, redirectTo });
  } catch (error) {
    // signIn() throws (rather than returning null) when the Credentials
    // provider's authorize() returns null. It also throws Next.js's
    // internal redirect signal on success — that isn't an AuthError, so it
    // falls through to the rethrow below and Next.js handles the redirect.
    if (error instanceof AuthError) {
      return { error: GENERIC_LOGIN_ERROR };
    }
    throw error;
  }

  return { error: null };
}
