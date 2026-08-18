import { NextResponse } from "next/server";
import { Feature } from "@/generated/prisma/enums";
import { buildExcelWorkbook } from "@/lib/excel/export";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";

/**
 * `GET /api/export/excel`
 *
 * Streams a 3-sheet `.xlsx` (Lead Sheet, Customer Sheet, Sales Person) as a
 * file download — the server-side counterpart of the prototype's
 * `exportToExcel()`. Scoped via `buildExcelWorkbook`'s use of
 * `getScopedWhere`/`scopedSalesPersonWhere` (a linked Sales Agent only ever
 * downloads their own rows) and gated by `Feature.EXPORT_IMPORT` `'read'`,
 * same pattern as `src/app/api/leads/check-phone/route.ts`: this Route
 * Handler is reached directly (not behind the `(protected)` layout's
 * redirect-to-login), so it re-checks auth + permission itself rather than
 * relying on any page wrapper.
 */
export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    requirePermission(ctx, Feature.EXPORT_IMPORT, "read");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    throw error;
  }

  const workbook = await buildExcelWorkbook(ctx);
  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Inspire_Broadband_CRM_${stamp}.xlsx"`,
    },
  });
}
