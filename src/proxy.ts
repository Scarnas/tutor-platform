import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, type NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { contentSecurityPolicy } from "@/server/security-headers";

const handleI18nRouting = createIntlMiddleware(routing);
const cspOptions = {
  isDevelopment: process.env.NODE_ENV === "development",
  isHttps: process.env.APP_URL?.startsWith("https://") ?? false,
};

/** Localised routing plus a per-request CSP nonce. */
export default function proxy(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, cspOptions);

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);

  const response = handleI18nRouting(new NextRequest(request, { headers }));
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!api|og|_next|_vercel|.*\\..*).*)"],
};
