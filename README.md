# TutorBase

A tutoring agency for Lithuania. Families send a request, the agency matches them with a vetted
tutor, and lessons are booked, paid for, delivered and reviewed through the platform. The public
site is server-rendered in Lithuanian; English can be added by supplying a second message
catalogue.

## Quick start

Requirements: Node.js 22.12 or newer, npm, Docker.

```bash
cp .env.example .env        # defaults work with the Docker services below
docker compose up -d        # PostgreSQL 17 on :5432, Mailpit on :1025 (SMTP) and :8025 (inbox)
npm install
npm run db:migrate          # applies SQL migrations and syncs the subject list
npm run db:seed             # optional: clearly labelled demo accounts and tutors
npm run dev                 # http://localhost:3000
npm run worker              # in a second terminal: sends emails, reminders, releases holds
```

Emails sent in development appear in Mailpit at <http://localhost:8025>.

The seed prints the demo accounts. They all live under `@demo.tutorbase.test` with the password
`tutorbase-demo-2026` (override with `SEED_PASSWORD`): `admin`, `tevai` (a parent with one student
and 150 EUR of balance), `korepetitorius` and three more approved tutors, and `paraiska` (a tutor
application awaiting review). Remove every demo record with `npm run db:seed:remove`.

For a real deployment create the first admin with
`npm run admin:create -- "Vardas Pavardė" vardas@imone.lt`. It prints a one-time link on which
the admin sets their own password.

## Commands

| Command                                 | What it does                                                    |
| --------------------------------------- | --------------------------------------------------------------- |
| `npm run dev` / `build` / `start`       | Next.js development server, production build, production server |
| `npm run worker`                        | Background worker (pg-boss): emails and scheduled jobs          |
| `npm run db:generate`                   | Generate a migration from schema changes                        |
| `npm run db:migrate`                    | Apply migrations to `DATABASE_URL`                              |
| `npm run db:migrate:test`               | Apply migrations to `TEST_DATABASE_URL`                         |
| `npm run db:seed` / `db:seed:remove`    | Create or remove demo data (refuses to run in production)       |
| `npm run admin:create`                  | Create an admin account                                         |
| `npm run typecheck` / `lint` / `format` | TypeScript, ESLint, Prettier                                    |
| `npm run test`                          | Vitest: unit tests and integration tests                        |
| `npm run test:unit`                     | Unit tests only (no database needed)                            |
| `npm run test:integration`              | Integration tests against `TEST_DATABASE_URL`                   |
| `npm run test:e2e`                      | Playwright: builds the app and runs the browser flows           |
| `npm run check`                         | Typecheck, lint, format check and Vitest in one go              |

The integration and e2e suites need the Docker services running. The first e2e run also needs
`npx playwright install chromium`.

## Environment variables

Every variable is validated at startup by `src/config/env.ts`; the process refuses to start with
a message naming what is wrong.

| Variable                     | Required                     | Purpose                                                                                                                                                              |
| ---------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`                    | yes                          | Public origin without a trailing slash. Used in emails, canonical URLs and payment redirects. HTTPS here switches on Secure cookies and `upgrade-insecure-requests`. |
| `DATABASE_URL`               | yes                          | PostgreSQL connection string.                                                                                                                                        |
| `TEST_DATABASE_URL`          | for tests                    | A separate database for the integration and e2e suites. Must differ from `DATABASE_URL`.                                                                             |
| `EMAIL_PROVIDER`             | no (default `smtp`)          | `smtp` or `resend`.                                                                                                                                                  |
| `EMAIL_FROM`                 | yes                          | Sender, for example `TutorBase <labas@example.lt>`.                                                                                                                     |
| `ADMIN_EMAIL`                | yes                          | Inbox for new requests, tutor applications and contact messages.                                                                                                     |
| `SMTP_HOST`                  | when `EMAIL_PROVIDER=smtp`   | SMTP server.                                                                                                                                                         |
| `SMTP_PORT`                  | no (default `1025`)          | SMTP port. `465` uses implicit TLS.                                                                                                                                  |
| `SMTP_USER`, `SMTP_PASSWORD` | no                           | SMTP credentials, if the server needs them.                                                                                                                          |
| `RESEND_API_KEY`             | when `EMAIL_PROVIDER=resend` | Resend API key.                                                                                                                                                      |
| `CARD_PAYMENTS`              | no (default `on`)            | `off` runs without card payments: lessons are paid from balance credit, and the Stripe keys are not required in production.                                          |
| `STRIPE_SECRET_KEY`          | in production, unless off    | Stripe secret key.                                                                                                                                                   |
| `STRIPE_WEBHOOK_SECRET`      | in production, unless off    | Signing secret of the webhook endpoint.                                                                                                                              |
| `SEED_PASSWORD`              | no                           | Password for demo accounts created by `db:seed`.                                                                                                                     |
| `MAILPIT_URL`                | no                           | Mailpit API for the e2e suite (default `http://localhost:8025`).                                                                                                     |

The two Stripe variables must be set together. Without them (allowed outside production) card
payments are switched off in the UI and lessons are paid from balance, which an admin can top up
by hand. They are not needed at build time, only when the production server starts.

### Stripe

1. Create a webhook endpoint for `https://<your-domain>/api/payments/stripe/webhook` with the
   events `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed` and `checkout.session.expired`.
2. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
3. Locally: `stripe listen --forward-to localhost:3000/api/payments/stripe/webhook`.

## Architecture

One Next.js (App Router) application and one worker process, both talking to PostgreSQL. There
is no other infrastructure: the job queue (pg-boss), sessions and rate limits all live in
Postgres.

```
src/
  app/            Routes. Thin: a page loads data, checks permission, renders.
    [locale]/(site)      public site          (auth)     sign-in pages
    [locale]/(account)   family account       (teach)    tutor area      (admin)  admin area
    api/                 Stripe webhook, data export, health check, site events, CSV export
  domain/         Business rules as pure functions. No I/O, no framework (enforced by ESLint).
                  availability, pricing, cancellation, lesson-status, matching, consent, time
  features/       One folder per feature: queries, services (transactions), server actions, UI.
                  features/insights holds the anonymous site statistics (see below).
  server/         Infrastructure: db, auth, authz, email, payments, jobs, rate limiting, logging.
  content/        Routing config, page meta catalogue, subject list, per-page content slots.
  config/         env validation, business policy, site facts, cookie categories.
  ui/             Presentational components built on the design tokens.
  i18n/           next-intl wiring.
  worker.ts       Background worker entry point.
messages/lt/      UI copy, one JSON file per feature.
drizzle/          Versioned SQL migrations.
tests/            unit/ (pure), integration/ (real Postgres), e2e/ (Playwright).
docs/design.md    The design brief the UI follows.
```

### Where the rules live

- **Policy values** (24-hour cancellation window, lesson lengths, commission, balance packages,
  reminder times, minimum age for a student login) are in `src/config/policy.ts`. Nothing else
  hard-codes them, including the public copy, which reads them from there.
- **Availability** is computed in `src/domain/availability.ts` from weekly rules plus dated
  exceptions, in Europe/Vilnius wall-clock time, minus lessons already holding time. Both DST
  transitions are unit-tested.
- **Double booking** is prevented by PostgreSQL: `lessons` has `EXCLUDE USING gist` constraints
  on tutor and time range, and on student and time range, for lessons in a slot-holding status
  (`drizzle/0001_booking_constraints.sql`). Application code checks availability to give a
  helpful message; the constraint is the guarantee. A test runs six concurrent bookings for one
  slot and expects exactly one to succeed.
- **Authorization** is one function, `can(actor, permission)` in `src/server/authz/policy.ts`.
  Pages and server actions reach it through `src/server/authz/guard.ts`. The UI hides what it
  forbids but never decides.
- **Money** is integer cents everywhere. A family's balance is the sum of an append-only ledger
  (`package_credits`), read under a row lock when a booking spends it.
- **Payments** go through `PaymentProvider` (`src/server/payments/provider.ts`). Stripe is the
  only implementation; Paysera or Montonio would implement the same four methods. Webhooks are
  verified against the raw body, and each event id is recorded in the same transaction as its
  effects, so redelivery is harmless.
- **Discounts** never touch the list price. A lesson keeps `price_cents` (the tutor's payout
  is worked out from it) and carries `discount_cents`; the family pays the difference
  (`chargedCents` in `src/domain/pricing.ts`), and cancellation fees and refunds are shares of
  that. The agency bears every discount. Two sources, never added together, the larger wins
  (`src/domain/discounts.ts`):
  - the **welcome offer** in `policy.welcomeOffer`: the first lesson free and the next three 20%
    off, capped at `maxDiscountCents` per lesson. A lesson the family cancels after the free
    change deadline still uses up its place, and `guardians.welcome_offer_enabled` lets the
    offer be withdrawn from one family (there is no screen for it yet; set it in the database);
  - **promo codes**, created at `/admin/nuolaidu-kodai`: a percentage or an amount off one
    lesson, with an end date, a total limit and a per-family limit. Uses are counted from the
    lessons that carry the code, so a cancelled lesson gives its use back.
    A lesson a discount makes free is confirmed at once and creates no payment or ledger row.
- **Weekly series.** `bookLesson` takes `weeks` (up to `policy.booking.maxSeriesWeeks`) and
  books the same Vilnius wall-clock time on consecutive weeks, all or nothing. Paid from
  balance, each lesson is debited separately. Paid by card, the checkout is a balance top-up
  for the total (a `packages` row with `series_id`) that `confirmSeriesLessons` spends on the
  lessons when the webhook arrives; a week whose slot was lost while paying is skipped and its
  share stays in the balance. Either way every lesson ends up an ordinary balance-paid lesson,
  so it is cancelled, refunded (to the balance) and rescheduled on its own.
- **Tutor photos** live in PostgreSQL (`tutor_photos`): an upload is re-encoded by `sharp` to a
  512 px square WebP with metadata stripped (`src/server/images.ts`), waits for an admin under
  "Nuotraukos" in `/admin/paraiskos`, and is served by `/api/tutor-photos/[id]`. Only an
  approved photo is public; the previous one stays up until its replacement is approved.
- **Email** is an outbox: a row in `email_events` is written in the same transaction as the
  change it reports, then the worker renders and sends it. A sweep retries anything left behind.
  Templates are typed and validated (`src/server/email/templates.ts`).

### Site statistics

The site counts its own traffic, with no third party and nothing stored on the visitor's device.
`src/features/insights` is the whole of it:

- **What is collected.** Page views with the referring host and `utm_*` tags, tutor list
  searches (the filters and the number of results), request form steps reached, booking page
  opened and slot picked, the outcome shown on the payment return page, Core Web Vitals, 404s
  and errors. The list of events and what each may carry is one zod schema, `events.ts`; every
  value is an enum, a number or a code identifier, never free text.
- **What is never collected.** No cookie, no `localStorage`, no IP address (it is only hashed
  into the existing rate-limit counter), no User-Agent (reduced to phone, tablet or computer),
  no query strings, no account. A random id held in the page's memory links the events of one
  page load and is gone on reload. Visitors whose browser sends Do Not Track or Global Privacy
  Control are not counted, and neither are bots. Only the public site and sign-in pages report;
  ids are stripped from any path.
- **How.** A client component in `PublicShell` and `<TrackEvent>` on server-rendered pages queue
  events and post them to `/api/events` with `sendBeacon`. Server errors are recorded by
  `onRequestError` in `src/instrumentation.ts`. Everything lands in one table, `site_events`,
  and is deleted after `policy.insights.retentionMonths` (24) by the nightly cleanup job.
- **Reading it.** `/admin/ataskaitos` has tabs for traffic, demand, the path from request or
  booking page to a lesson, and site health. Conversions are not re-collected: those tabs join
  the anonymous steps to `requests`, `lessons`, `payments` and `email_events`. The same page
  links to CSV downloads (`/api/admin/insights/export?dataset=events|requests|lessons&from=&to=`,
  dates as `YYYY-MM-DD`, last 90 days by default). Requests and lessons are exported without
  names, contact details, messages or notes.

To record something new, add an event to `events.ts` and call `track()` from a client component
or render `<TrackEvent>` from a server one.

### SEO readiness

No SEO copy or structured data is written yet. The structure is in place:

- `getPageMeta()` (`src/content/meta.ts`) is the only source of a page's title, description,
  canonical URL and OpenGraph image. It reads `src/content/lt/meta.ts`, which must have an entry
  for every route (a missing one is a type error).
- Public URL slugs are defined once in `src/content/routes.ts`. To rename one, change it there
  and add the old path to `redirects` in the same file.
- Subject and tutor pages render from data and accept optional `intro`, `sections`, `faq` and
  `meta` from `src/content/lt/pages.ts`.
- `src/app/sitemap.ts` and `src/app/robots.ts` are wired to the route config and switched off by
  `src/content/seo.ts`: until `indexingEnabled` is set to `true` the sitemap is empty and robots
  disallows everything.

## Decisions worth knowing about

- **Sessions instead of Auth.js.** Auth.js's credentials provider only supports JWT sessions,
  and this app needs to revoke sessions on the server (password reset, suspension, account
  deletion). Sessions are opaque random tokens stored as SHA-256 hashes, in an `httpOnly`,
  `SameSite=Lax` cookie. Passwords use argon2id.
- **TypeScript 6.0, not 7.** `typescript-eslint` does not support TypeScript 7 yet.
- **No trailing slashes** in URLs (`/korepetitoriai/matematika`). One canonical form, and API
  routes such as the Stripe webhook are not redirected.
- **CSRF.** All mutations are Server Actions, which Next.js protects by comparing `Origin` with
  `Host`, plus the `SameSite=Lax` session cookie. The only cross-site POST accepted is the
  Stripe webhook, which is authenticated by its signature.
- **Content Security Policy** is set per request with a script nonce (`src/proxy.ts`), so pages
  render dynamically. Inline styles are allowed because Radix injects a style element for
  dialogs. React gives forms a `javascript:` placeholder action before hydration, which browser
  dev tools report as a CSP notice; it is never executed.
- **Registration never reveals whether an email is registered.** The same screen is shown either
  way, and sign-in for an unknown address takes as long as for a known one.
- **Minors.** Only a first name, class, birth year and optional learning notes are stored for a
  student. A guardian's consent is recorded for anyone who may be under 18. Age is derived from
  the birth year assuming the latest possible birthday. Students under 16 never get a login.
- **Account deletion erases personal data in place** and keeps lessons and payments without
  identifying detail, since accounting records must be retained. It is blocked while lessons are
  still scheduled.
- **Reviews** can only be written for a completed lesson, one per lesson, and are invisible until
  an admin publishes them. Admins can publish or reject but cannot edit them. None are seeded.
- **A payment that completes after its slot hold lapsed** is still honoured: the lesson is
  revived if the time is free, otherwise the payment is refunded automatically.
- **Tutors may edit their approved profile** without a second review. Suspension is the control.
  The portrait is the exception: a new photo is public only after an admin approves it.

## What is placeholder

- Legal pages (privacy, terms, cookies) are marked placeholders, not legal text. The cookie list
  on the cookie page is factual.
- Company details (`src/config/site.ts`) are empty, and the contact page and receipts say so.
- Receipts are payment receipts, not VAT invoices.
- Demo tutors have no photographs; a profile without an approved photo shows initials.
- Prices, packages, the commission and the welcome offer (including its 30 EUR cap per lesson)
  in `src/config/policy.ts` are starting values to review.

## Tests

- `tests/unit`: availability and slots (including DST), pricing, cancellation, the lesson state
  machine, matching, the authorization matrix, routing and meta config, calendar files, what a
  site event may contain, CSV escaping.
- `tests/integration`: against a real PostgreSQL database. Booking and its database constraint,
  cancellation and refunds, rescheduling, webhook signature and idempotency, registration,
  tutor approval, matching, reviews, consent, data export and deletion, reports, rate limits,
  site statistics and their retention, the welcome offer and promo codes, weekly series by
  balance and by card, tutor photos.
- `tests/e2e`: Playwright against a production build, with emails read back from Mailpit.
  Request, sign-up, password reset, booking, cancellation, rescheduling, tutor application and
  approval, lesson completion and review moderation, access control, fonts and headers,
  anonymous visit counting and its opt-out, a free first lesson, promo codes, a weekly series,
  photo upload and approval.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, format check and all three suites.
