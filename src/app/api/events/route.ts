import { env } from "@/config/env";
import { MAX_BATCH_BYTES } from "@/features/insights/events";
import { batchToRows } from "@/features/insights/normalize";
import { recordSiteEvents } from "@/features/insights/record";
import { logger } from "@/server/logger";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/request-context";

const accepted = () => new Response(null, { status: 204 });

/**
 * Receives anonymous site events from our own pages. It answers 204 whatever happens, so it
 * tells a caller nothing, and it stores neither the IP address (used only for the hashed
 * rate-limit counter) nor the User-Agent (reduced to a device class).
 */
export async function POST(request: Request): Promise<Response> {
  const sameOrigin =
    request.headers.get("sec-fetch-site") === "same-origin" ||
    request.headers.get("origin") === env.APP_URL;
  if (!sameOrigin) return accepted();

  try {
    const text = await request.text();
    if (text.length > MAX_BATCH_BYTES) return accepted();
    const rows = batchToRows(JSON.parse(text), {
      userAgent: request.headers.get("user-agent"),
      appUrl: env.APP_URL,
    });
    if (rows.length === 0) return accepted();
    if (!(await consumeRateLimit("siteEvent", await clientIp()))) return accepted();
    await recordSiteEvents(rows);
  } catch (error) {
    if (!(error instanceof SyntaxError)) logger.error("insights.ingest_failed", error);
  }
  return accepted();
}
