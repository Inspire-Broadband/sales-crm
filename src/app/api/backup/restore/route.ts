import { NextResponse, type NextRequest } from "next/server";
import { Feature } from "@/generated/prisma/enums";
import { restoreFromBackup } from "@/lib/backup/json";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";

/**
 * `POST /api/backup/restore`
 *
 * Uploads a JSON backup document (as produced by `GET /api/backup`) and
 * restores every table from it, inside a transaction — see
 * `@/lib/backup/json.ts`'s `restoreFromBackup` doc comment for the full
 * id-preservation and Zod-validate-before-write contract. Gated the same
 * way as the backup download (`Feature.ADMIN_USERS`), but on `'write'`
 * rather than `'read'` — this is the single most destructive operation in
 * the app (it wipes and replaces every table), so it deliberately does NOT
 * ride on the `'read'` action the download uses.
 *
 * A malformed request body (not valid JSON at all, or valid JSON that
 * fails `fullBackupSchema`) is rejected with a 400 and a plain-text
 * reason — `restoreFromBackup` itself never touches the database until
 * validation has already passed, so a bad upload here is a clean no-op,
 * not a partially-applied restore.
 *
 * Passes `ctx.userId` through as `operatorUserId` so `restoreFromBackup`
 * can preserve *this* caller's own credentials across the restore instead
 * of force-resetting them along with every other restored User — without
 * this, the Admin who runs a restore would lock themselves out with no
 * in-app recovery path (see `restoreFromBackup`'s "Operator lockout" doc
 * section for the full story). A `result.warning` (e.g. the restored
 * backup didn't actually contain this operator's own account) is passed
 * through in the response for the caller to surface.
 */
export async function POST(request: NextRequest) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    throw error;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body is not valid JSON" }, { status: 400 });
  }

  const result = await restoreFromBackup(body, { operatorUserId: ctx.userId });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true, ...(result.warning ? { warning: result.warning } : {}) });
}
