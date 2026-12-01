// Names shared by the admin UI, validators and server. Plain data only, so it is
// safe to import from browser code.

export const TABLE_NAMES = [
  "users",
  "sessions",
  "auth_tokens",
  "login_attempts",
  "sites",
  "reviews",
  "subscriptions",
  "addons",
  "user_addons",
  "invoices",
  "chat_conversations",
  "chat_messages",
  "site_analyses",
  "leads",
  "audit_log",
  "settings",
  "email_outbox",
  "cookie_consents",
] as const;
export type TableName = (typeof TABLE_NAMES)[number];

export const SETTING_KEYS = [
  "pricing.plans",
  "features.signup",
  "features.reviews",
  "features.chatSupport",
  "texts.portalWelcome",
  "texts.supportEmail",
  "cookies.policyVersion",
  "email.templates",
  "templates.overrides",
  "content.home",
  "content.homeDraft",
  "content.pages",
  "content.pagesDraft",
] as const;
