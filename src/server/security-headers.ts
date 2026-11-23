/** Headers that do not vary per request. The CSP carries a nonce and is set in src/proxy.ts. */
export const staticSecurityHeaders: readonly { key: string; value: string }[] = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

/**
 * The only third party is the Meta Pixel, which runs only after marketing consent. Its script is
 * added by the site's own (nonce-trusted) code, so 'strict-dynamic' admits it; Meta's endpoints
 * are allowed for the requests it sends. Stripe Checkout is a full-page redirect, so it needs no
 * frame or script allowance.
 */
const META = ["https://connect.facebook.net", "https://www.facebook.com"];

export function contentSecurityPolicy(
  nonce: string,
  options: { isDevelopment: boolean; isHttps: boolean },
): string {
  const { isDevelopment, isHttps } = options;
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (isDevelopment) scriptSrc.push("'unsafe-eval'");
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": scriptSrc,
    // Inline styles are allowed: Radix injects a style element to lock scrolling behind a
    // dialog. Scripts remain nonce-only, which is the protection that matters against XSS.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://www.facebook.com"],
    "font-src": ["'self'"],
    "connect-src": isDevelopment ? ["'self'", "ws:", ...META] : ["'self'", ...META],
    "form-action": ["'self'", "https://checkout.stripe.com"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (isHttps) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}
