import { exportDataset, parseExportRange } from "@/features/insights/export";
import { toCsv } from "@/lib/csv";
import { getSessionUser } from "@/server/auth/session";
import { can } from "@/server/authz/policy";

/** Site events, requests or lessons as a CSV download for the agency's staff. Never cached. */
export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser();
  if (!user || !can(user, { action: "report.view" })) {
    return new Response("Unauthorized", { status: 401 });
  }
  const range = parseExportRange(new URL(request.url).searchParams, new Date());
  if (!range) return new Response("Bad Request", { status: 400 });

  const { header, rows } = await exportDataset(range);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(header, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tutorbase-${range.dataset}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
