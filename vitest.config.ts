import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";
import { defineConfig } from "vitest/config";

loadDotenv({ quiet: true });

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

/** Integration tests run against the dedicated test database, never the development one. */
const integrationEnv = {
  NODE_ENV: "test" as const,
  APP_URL: "http://localhost:3000",
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
  EMAIL_PROVIDER: "smtp",
  EMAIL_FROM: "TutorBase <labas@tutorbase.test>",
  ADMIN_EMAIL: "admin@tutorbase.test",
  SMTP_HOST: "localhost",
  STRIPE_SECRET_KEY: "sk_test_integration",
  STRIPE_WEBHOOK_SECRET: "whsec_integration",
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          env: integrationEnv,
          globalSetup: ["tests/integration/global-setup.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
        },
      },
    ],
  },
});
