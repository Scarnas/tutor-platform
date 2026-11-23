import "server-only";
import { headers } from "next/headers";

/**
 * The caller's IP, used only as a rate-limit identifier (it is hashed before storage).
 * Behind a proxy the first entry of X-Forwarded-For is the client.
 */
export async function clientIp(): Promise<string> {
  const store = await headers();
  const forwarded = store.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || store.get("x-real-ip") || "unknown";
}
