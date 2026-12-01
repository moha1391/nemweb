// Database schema (Postgres). Migrations are generated from this file with
// `bun run db:generate` and live in /drizzle.
import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- Users, roles and authentication ---------- */

export const roleEnum = pgEnum("role", ["superadmin", "customer"]);

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    // Only the superadmin logs in with a username; customers use their e-mail.
    username: text("username"),
    passwordHash: text("password_hash").notNull(),
    // False for accounts made in the wizard until the owner picks a password via the mailed link.
    passwordSet: boolean("password_set").notNull().default(true),
    role: roleEnum("role").notNull().default("customer"),
    name: text("name"),
    company: text("company"),
    phone: text("phone"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    // Optional TOTP second factor (prepared; enforced once enabled).
    totpSecret: text("totp_secret"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(sql`lower(${t.email})`), uniqueIndex("users_username_idx").on(t.username)],
);

export const sessionAreaEnum = pgEnum("session_area", ["admin", "portal"]);

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 of the cookie token; the raw token is never stored.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    area: sessionAreaEnum("area").notNull(),
    // Set when a superadmin is logged in as a customer.
    impersonatorId: uuid("impersonator_id").references(() => users.id, { onDelete: "cascade" }),
    ip: text("ip"),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const tokenPurposeEnum = pgEnum("token_purpose", ["verify_email", "reset_password"]);

export const authTokens = pgTable("auth_tokens", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  purpose: tokenPurposeEnum("purpose").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

// One row per login attempt; used for rate limiting by account and by IP.
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    area: sessionAreaEnum("area").notNull(),
    identifier: text("identifier").notNull(),
    ip: text("ip"),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_lookup_idx").on(t.area, t.identifier, t.createdAt), index("login_attempts_ip_idx").on(t.ip, t.createdAt)],
);

/* ---------- Websites ---------- */

export const siteStatusEnum = pgEnum("site_status", ["draft", "published-pending", "published"]);

export const sites = pgTable(
  "sites",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    slug: text("slug").notNull().unique(),
    customDomain: text("custom_domain").unique(),
    status: siteStatusEnum("status").notNull().default("draft"),
    templateId: text("template_id").notNull(),
    // The structured Site document rendered by src/components/site-renderer.tsx.
    data: jsonb("data").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sites_user_idx").on(t.userId)],
);

// Images customers upload for their sites. Stored in Postgres (base64, already
// compressed to WebP/JPEG in the browser) so there is no extra storage service to run;
// served from /media/<id> by src/server.ts. Swap for object storage when volume grows.
export const media = pgTable(
  "media",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mime: text("mime").notNull(),
    dataB64: text("data_b64").notNull(),
    bytes: integer("bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    createdAt: createdAt(),
  },
  (t) => [index("media_user_idx").on(t.userId)],
);

// Messages sent through the contact form on a published customer site.
export const contactMessages = pgTable(
  "contact_messages",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contact: text("contact").notNull(),
    message: text("message").notNull(),
    ipHash: text("ip_hash"),
    // Sent from the owner's test version of the site; deleted when the site is published.
    isTest: boolean("is_test").notNull().default(false),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("contact_messages_site_idx").on(t.siteId, t.createdAt)],
);

export const reviewSourceEnum = pgEnum("review_source", ["manual", "google"]);

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    author: text("author").notNull(),
    text: text("text").notNull(),
    rating: smallint("rating").notNull(),
    reviewDate: date("review_date"),
    hidden: boolean("hidden").notNull().default(false),
    source: reviewSourceEnum("source").notNull().default("manual"),
    externalId: text("external_id"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("reviews_site_idx").on(t.siteId), uniqueIndex("reviews_external_idx").on(t.siteId, t.source, t.externalId)],
);

/* ---------- Plans, subscriptions and add-ons ---------- */

export const subscriptionStatusEnum = pgEnum("subscription_status", ["trial", "active", "past_due", "canceled"]);
export const billingIntervalEnum = pgEnum("billing_interval", ["monthly", "yearly"]);

export const subscriptions = pgTable("subscriptions", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  planId: text("plan_id").notNull(),
  status: subscriptionStatusEnum("status").notNull().default("trial"),
  interval: billingIntervalEnum("interval").notNull().default("monthly"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const addons = pgTable("addons", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  // Prices in øre to avoid rounding errors.
  monthlyPriceOre: integer("monthly_price_ore").notNull(),
  stripePriceId: text("stripe_price_id"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const addonStatusEnum = pgEnum("addon_status", ["active", "canceled"]);

export const userAddons = pgTable(
  "user_addons",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addonId: text("addon_id")
      .notNull()
      .references(() => addons.id),
    status: addonStatusEnum("status").notNull().default("active"),
    stripeSubscriptionItemId: text("stripe_subscription_item_id"),
    activatedAt: timestamp("activated_at", { withTimezone: true }).notNull().defaultNow(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("user_addons_unique_idx").on(t.userId, t.addonId)],
);

export const invoiceStatusEnum = pgEnum("invoice_status", ["draft", "open", "paid", "void"]);

export const invoices = pgTable("invoices", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  number: text("number").notNull().unique(),
  amountOre: integer("amount_ore").notNull(),
  status: invoiceStatusEnum("status").notNull().default("open"),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  pdfUrl: text("pdf_url"),
  stripeInvoiceId: text("stripe_invoice_id"),
});

/* ---------- Chat support (add-on; feature built in a later phase) ---------- */

export const chatStatusEnum = pgEnum("chat_status", ["open", "needs_human", "closed"]);

export const chatConversations = pgTable(
  "chat_conversations",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    visitorId: text("visitor_id").notNull(),
    visitorEmail: text("visitor_email"),
    status: chatStatusEnum("status").notNull().default("open"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("chat_conversations_site_idx").on(t.siteId, t.lastMessageAt)],
);

export const chatSenderEnum = pgEnum("chat_sender", ["visitor", "ai", "owner"]);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => chatConversations.id, { onDelete: "cascade" }),
    sender: chatSenderEnum("sender").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("chat_messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

/* ---------- Support between customers and NemWeb ---------- */

// A conversation a customer starts with NemWeb. While an admin is online it works as a live
// chat; otherwise it is a ticket, answered by mail and in the portal.
export const supportStatusEnum = pgEnum("support_status", ["open", "answered", "closed"]);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    // open: waiting for NemWeb; answered: NemWeb wrote last; closed: done (a new message reopens it).
    status: supportStatusEnum("status").notNull().default("open"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    customerReadAt: timestamp("customer_read_at", { withTimezone: true }),
    adminReadAt: timestamp("admin_read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("support_tickets_user_idx").on(t.userId, t.lastMessageAt), index("support_tickets_status_idx").on(t.status, t.lastMessageAt)],
);

export const supportAuthorEnum = pgEnum("support_author", ["customer", "admin"]);

export const supportMessages = pgTable(
  "support_messages",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    author: supportAuthorEnum("author").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("support_messages_ticket_idx").on(t.ticketId, t.createdAt)],
);

/* ---------- Google module: visitor statistics and SEO scans ---------- */

// What happened on a published site: a page view, or a visitor taking contact (call, booking,
// form, mail, directions). No cookies and no IP addresses: `visitor` is a hash of IP, browser and
// a salt that changes every day, so a visitor counts once a day and can never be traced back.
// On NemWeb's own pages (site_id null) also: start (the guide was opened) and signup (an account made).
export const siteHitKindEnum = pgEnum("site_hit_kind", ["view", "call", "booking", "form", "email", "directions", "start", "signup"]);

export const siteHits = pgTable(
  "site_hits",
  {
    id: id(),
    // null: NemWeb's own pages (nemweb.dk).
    siteId: text("site_id").references(() => sites.id, { onDelete: "cascade" }),
    kind: siteHitKindEnum("kind").notNull(),
    path: text("path").notNull(),
    // search, social, direct or other; and the referring site's host (never the full URL).
    source: text("source").notNull(),
    referrer: text("referrer"),
    device: text("device").notNull(),
    visitor: text("visitor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("site_hits_site_idx").on(t.siteId, t.createdAt)],
);

// Today's random salt for the visitor hash; yesterday's is deleted, so old hashes can never be
// matched to an IP again.
export const analyticsSalts = pgTable("analytics_salts", {
  day: date("day").primaryKey(),
  salt: text("salt").notNull(),
});

// The SEO score over time, so the customer can see what got better (or worse).
export const seoScans = pgTable(
  "seo_scans",
  {
    id: id(),
    // null: NemWeb's own front page.
    siteId: text("site_id").references(() => sites.id, { onDelete: "cascade" }),
    score: smallint("score").notNull(),
    keyword: text("keyword"),
    // [{ id, status, title }] of every check at the time.
    checks: jsonb("checks").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("seo_scans_site_idx").on(t.siteId, t.createdAt)],
);

/* ---------- Sales tools ---------- */

export const siteAnalyses = pgTable(
  "site_analyses",
  {
    id: id(),
    url: text("url").notNull(),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    performanceScore: smallint("performance_score"),
    seoScore: smallint("seo_score"),
    report: jsonb("report").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("site_analyses_url_idx").on(t.url, t.createdAt)],
);

export const leads = pgTable("leads", {
  id: id(),
  name: text("name").notNull(),
  industry: text("industry"),
  address: text("address"),
  phone: text("phone"),
  website: text("website"),
  source: text("source").notNull().default("manual"),
  externalId: text("external_id"),
  hasWebsite: boolean("has_website"),
  websiteOk: boolean("website_ok"),
  notes: text("notes"),
  createdAt: createdAt(),
});

/* ---------- Photo bank ---------- */

// One photo per wizard card (a trade or an area), fetched once from Unsplash and kept,
// so the cards cost no requests after the first visitor.
export const stockCache = pgTable("stock_cache", {
  key: text("key").primaryKey(),
  url: text("url").notNull(),
  credit: jsonb("credit").notNull(),
  createdAt: createdAt(),
});

/* ---------- Booking ---------- */

// The site's own booking: on or off, and the rules for when visitors can book.
export const bookingSettings = pgTable("booking_settings", {
  siteId: text("site_id")
    .primaryKey()
    .references(() => sites.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  // Earliest booking, in minutes from now; how far ahead; pause after each booking; free cancellation until.
  noticeMinutes: integer("notice_minutes").notNull().default(120),
  horizonDays: integer("horizon_days").notNull().default(60),
  bufferMinutes: integer("buffer_minutes").notNull().default(0),
  cancelHours: integer("cancel_hours").notNull().default(24),
  updatedAt: updatedAt(),
});

// What can be booked. Never deleted once used; `active` false hides it.
export const bookingServices = pgTable(
  "booking_services",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    // Øre; null shows no price.
    priceOre: integer("price_ore"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (t) => [index("booking_services_site_idx").on(t.siteId)],
);

// Who can be booked, each with their own week (null: the site's opening hours) and services.
export const bookingStaff = pgTable(
  "booking_staff",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    hours: jsonb("hours"),
    serviceIds: jsonb("service_ids").notNull().default(sql`'[]'::jsonb`),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (t) => [index("booking_staff_site_idx").on(t.siteId)],
);

// Holidays and blocked time for one person.
export const bookingTimeOff = pgTable(
  "booking_time_off",
  {
    id: id(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => bookingStaff.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    note: text("note"),
  },
  (t) => [index("booking_time_off_staff_idx").on(t.staffId, t.startsAt)],
);

export const bookingStatusEnum = pgEnum("booking_status", ["confirmed", "cancelled"]);

export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => bookingStaff.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => bookingServices.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    // Copied at booking time, so later edits to the service do not change past bookings.
    serviceName: text("service_name").notNull(),
    staffName: text("staff_name").notNull(),
    priceOre: integer("price_ore"),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerPhone: text("customer_phone"),
    note: text("note"),
    status: bookingStatusEnum("status").notNull().default("confirmed"),
    // The visitor's cancel link (only its hash is stored).
    cancelTokenHash: text("cancel_token_hash").notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: text("cancelled_by"),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    // When the owner saw it in the portal (unseen ones are the portal's notification).
    seenAt: timestamp("seen_at", { withTimezone: true }),
    // Made in the owner's test version: never blocks a time, deleted when the site is published.
    isTest: boolean("is_test").notNull().default(false),
    ipHash: text("ip_hash"),
    createdAt: createdAt(),
  },
  (t) => [
    index("bookings_site_idx").on(t.siteId, t.startsAt),
    index("bookings_staff_idx").on(t.staffId, t.startsAt),
    // A second guard against double booking: one confirmed booking per person and start time.
    uniqueIndex("bookings_staff_start_uq").on(t.staffId, t.startsAt).where(sql`status = 'confirmed' and not is_test`),
    uniqueIndex("bookings_cancel_token_uq").on(t.cancelTokenHash),
  ],
);

/* ---------- Administration ---------- */

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: roleEnum("actor_role"),
    // The customer an admin acted as, when impersonating.
    impersonatedUserId: uuid("impersonated_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadata: jsonb("metadata"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt), index("audit_log_actor_idx").on(t.actorId)],
);

// Global configuration editable from the admin (prices, feature flags, texts, e-mail templates).
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const emailStatusEnum = pgEnum("email_status", ["queued", "sent", "failed", "logged"]);

// Every e-mail the platform sends. In development they are only logged here.
export const emailOutbox = pgTable("email_outbox", {
  id: id(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  html: text("html").notNull(),
  text: text("text").notNull(),
  template: text("template"),
  status: emailStatusEnum("status").notNull().default("queued"),
  providerId: text("provider_id"),
  error: text("error"),
  createdAt: createdAt(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
});

// Proof of cookie consent (required to document consent under GDPR).
export const cookieConsents = pgTable(
  "cookie_consents",
  {
    id: id(),
    // Null means nemweb.dk itself; otherwise the customer site.
    siteId: text("site_id").references(() => sites.id, { onDelete: "cascade" }),
    consentId: text("consent_id").notNull(),
    categories: jsonb("categories").notNull(),
    policyVersion: text("policy_version").notNull(),
    // IP is stored hashed: enough to document consent, not to identify the visitor.
    ipHash: text("ip_hash"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("cookie_consents_consent_idx").on(t.consentId)],
);

// Short-lived locks shared by every server instance (src/server/lock.ts). On Vercel several
// copies of the app run at once, so a lock held only in memory would not stop the others.
export const locks = pgTable("locks", {
  key: text("key").primaryKey(),
  holder: text("holder").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
