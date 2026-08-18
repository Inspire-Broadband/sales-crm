import { NextResponse } from "next/server";
import { Feature } from "@/generated/prisma/enums";
import { exportFullBackup } from "@/lib/backup/json";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";

/**
 * `GET /api/backup`
 *
 * Downloads a whole-database JSON snapshot (every table, `passwordHash`
 * always excluded — see `@/lib/backup/json.ts`'s module doc comment for
 * why this is gated on `Feature.ADMIN_USERS` rather than
 * `Feature.EXPORT_IMPORT`). Same "re-check auth + permission itself, this
 * Route Handler is reached directly" pattern as
 * `src/app/api/export/excel/route.ts` / `src/app/api/leads/check-phone/route.ts`.
 */
export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "read");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    throw error;
  }

  const backup = await exportFullBackup();
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="Inspire_Broadband_CRM_Backup_${stamp}.json"`,
    },
  });
}
