import { NextResponse, type NextRequest } from "next/server";
import { findDuplicateLead } from "@/lib/leads/check-phone";
import { getCurrentUserContext } from "@/lib/scope";
import { PHONE_REGEX } from "@/lib/validation/lead";

/**
 * `GET /api/leads/check-phone?phone=...&excludeId=...`
 *
 * Backs the debounced phone-duplicate check in the Lead create/edit form
 * (`use-phone-duplicate-check.ts`). Only pages under the `(protected)` route
 * group get an automatic redirect-to-login on missing auth (via that route
 * group's layout) — a Route Handler like this one is reached directly, so
 * it re-checks `getCurrentUserContext()` itself and returns a plain 401
 * rather than relying on that layout.
 */
export async function GET(request: NextRequest) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const phone = request.nextUrl.searchParams.get("phone")?.trim() ?? "";
  const excludeId = request.nextUrl.searchParams.get("excludeId");

  // Not a syntactically valid phone yet (user is still typing) — nothing to
  // check, and definitely nothing to flag as a duplicate.
  if (!PHONE_REGEX.test(phone)) {
    return NextResponse.json({ duplicate: false });
  }

  const result = await findDuplicateLead(ctx, phone, excludeId);
  return NextResponse.json(result);
}
