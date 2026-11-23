import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { createdAt, id, timestamptz } from "./columns";
import { emailStatus } from "./enums";

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>(),
    createdAt: createdAt(),
  },
  (table) => [
    index("audit_log_entity_idx").on(table.entityType, table.entityId),
    index("audit_log_created_idx").on(table.createdAt),
  ],
);

export const emailEvents = pgTable(
  "email_events",
  {
    id: id(),
    template: text("template").notNull(),
    toEmail: text("to_email").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** Props the template is rendered with when the worker sends it. */
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    /** Prevents the same reminder or receipt being sent twice. */
    dedupeKey: text("dedupe_key"),
    status: emailStatus("status").notNull().default("queued"),
    providerMessageId: text("provider_message_id"),
    error: text("error"),
    sentAt: timestamptz("sent_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("email_events_dedupe_unique").on(table.dedupeKey),
    index("email_events_status_idx").on(table.status, table.createdAt),
  ],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamptz("window_start").notNull(),
    count: integer("count").notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);

/**
 * Anonymous facts about the site itself: page views, searches, funnel steps, Web Vitals and
 * errors. A row is never linked to an account and holds no IP address or User-Agent.
 */
export const siteEvents = pgTable(
  "site_events",
  {
    id: id(),
    name: text("name").notNull(),
    /** Random, kept only in the page's memory: it links the events of one page load. */
    visitId: uuid("visit_id"),
    /** Public pathname without the query string. */
    path: text("path"),
    /** Internal route id, so every tutor page can be counted as one kind of page. */
    route: text("route"),
    referrerHost: text("referrer_host"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    device: text("device"),
    props: jsonb("props").$type<Record<string, string | number | boolean | null>>(),
    createdAt: createdAt(),
  },
  (table) => [
    index("site_events_name_created_idx").on(table.name, table.createdAt),
    index("site_events_created_idx").on(table.createdAt),
  ],
);
