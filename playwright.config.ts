import { defineConfig, devices } from "@playwright/test";
import { config as loadDotenv } from "dotenv";

loadDotenv({ quiet: true });

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error("TEST_DATABASE_URL must be set to run the e2e tests");

/**
 * The e2e suite runs a production build against the test database, with the worker sending
 * real emails to Mailpit. Stripe keys are placeholders: these flows pay from balance, and the
 * card path is covered by the webhook integration tests.
 */
const serverEnv = {
  NODE_ENV: "production",
  APP_URL: baseURL,
  DATABASE_URL: testDatabaseUrl,
  EMAIL_PROVIDER: "smtp",
  EMAIL_FROM: "TutorBase <labas@tutorbase.test>",
  ADMIN_EMAIL: "admin@tutorbase.test",
  SMTP_HOST: process.env.SMTP_HOST ?? "localhost",
  SMTP_PORT: process.env.SMTP_PORT ?? "1025",
  STRIPE_SECRET_KEY: "sk_test_e2e_placeholder",
  STRIPE_WEBHOOK_SECRET: "whsec_e2e_placeholder",
  PORT: String(PORT),
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 45_000,
  use: {
    baseURL,
    locale: "lt-LT",
    timezoneId: "Europe/Vilnius",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "chromium", use: devices["Desktop Chrome"], dependencies: ["setup"] },
  ],
  webServer: {
    command: "npm run e2e:serve",
    url: `${baseURL}/api/health`,
    env: serverEnv,
    timeout: 240_000,
    reuseExistingServer: false,
    stdout: "pipe",
  },
});
