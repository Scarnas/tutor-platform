import { z } from "zod";

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === "" ? undefined : value));

/**
 * `next build` evaluates server modules without the runtime secrets (as in a Docker build), so
 * the production-only requirements are checked when the server starts, not while it compiles.
 */
const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_URL: z.url(),
    DATABASE_URL: z.url(),
    EMAIL_PROVIDER: z.enum(["smtp", "resend"]).default("smtp"),
    EMAIL_FROM: z.string().min(3),
    ADMIN_EMAIL: z.email(),
    SMTP_HOST: optionalString,
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    RESEND_API_KEY: optionalString,
    /** "off" launches without card payments: lessons are paid from balance credit only. */
    CARD_PAYMENTS: z.enum(["on", "off"]).default("on"),
    STRIPE_SECRET_KEY: optionalString,
    STRIPE_WEBHOOK_SECRET: optionalString,
  })
  .superRefine((env, ctx) => {
    const require = (key: keyof typeof env, reason: string) => {
      if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `Required ${reason}` });
    };
    if (env.EMAIL_PROVIDER === "smtp") require("SMTP_HOST", "when EMAIL_PROVIDER=smtp");
    if (env.EMAIL_PROVIDER === "resend") require("RESEND_API_KEY", "when EMAIL_PROVIDER=resend");
    if (env.NODE_ENV === "production" && env.CARD_PAYMENTS === "on" && !isBuildPhase) {
      require("STRIPE_SECRET_KEY", "in production unless CARD_PAYMENTS=off");
      require("STRIPE_WEBHOOK_SECRET", "in production unless CARD_PAYMENTS=off");
    }
    if (Boolean(env.STRIPE_SECRET_KEY) !== Boolean(env.STRIPE_WEBHOOK_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["STRIPE_WEBHOOK_SECRET"],
        message: "STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET must be set together",
      });
    }
  });

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);

/** Cookies are marked Secure whenever the site is served over HTTPS. */
export const useSecureCookies = env.APP_URL.startsWith("https://");
