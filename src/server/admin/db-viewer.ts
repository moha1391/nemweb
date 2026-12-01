// Read-only table browser for the admin. Secrets are never selected from the database.
import { asc, count, desc, getTableColumns, ilike, or, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { getDb, schema } from "../db";
import type { TableName } from "@/lib/admin-shared";

const TABLES: Record<TableName, PgTable> = {
  users: schema.users,
  sessions: schema.sessions,
  auth_tokens: schema.authTokens,
  login_attempts: schema.loginAttempts,
  sites: schema.sites,
  reviews: schema.reviews,
  subscriptions: schema.subscriptions,
  addons: schema.addons,
  user_addons: schema.userAddons,
  invoices: schema.invoices,
  chat_conversations: schema.chatConversations,
  chat_messages: schema.chatMessages,
  site_analyses: schema.siteAnalyses,
  leads: schema.leads,
  audit_log: schema.auditLog,
  settings: schema.settings,
  email_outbox: schema.emailOutbox,
  cookie_consents: schema.cookieConsents,
};

// Columns that are never shown: password hashes, secrets, token hashes and mail bodies
// (which can contain login links).
export const REDACTED: Partial<Record<TableName, string[]>> = {
  users: ["passwordHash", "totpSecret"],
  sessions: ["id"],
  auth_tokens: ["tokenHash"],
  email_outbox: ["html", "text"],
};

export type Cell = string | number | boolean | null;
const cell = (v: unknown): Cell => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : (v as Cell));

export async function listTables() {
  const db = await getDb();
  return Promise.all(
    (Object.keys(TABLES) as TableName[]).map(async (name) => {
      const [row] = await db.select({ n: count() }).from(TABLES[name]);
      return { name, rows: row?.n ?? 0 };
    }),
  );
}

export async function queryTable(p: { table: TableName; page: number; sort?: string | undefined; dir: "asc" | "desc"; q: string }) {
  const db = await getDb();
  const table = TABLES[p.table];
  const hidden = REDACTED[p.table] ?? [];
  const columns = Object.entries(getTableColumns(table) as Record<string, PgColumn>);
  const visible = columns.filter(([key]) => !hidden.includes(key));
  const sortCol = visible.find(([key]) => key === p.sort)?.[1] ?? columns.find(([key]) => key === "createdAt")?.[1] ?? visible[0]![1];
  const searchable = visible.filter(([, c]) => ["string", "json"].includes(c.dataType)).map(([, c]) => c);
  const cond = p.q && searchable.length ? or(...searchable.map((c) => ilike(sql`${c}::text`, `%${p.q}%`))) : undefined;
  const pageSize = 50;
  const [rows, [total]] = await Promise.all([
    db
      .select(Object.fromEntries(visible) as Record<string, PgColumn>)
      .from(table)
      .where(cond)
      .orderBy(p.dir === "asc" ? asc(sortCol) : desc(sortCol))
      .limit(pageSize)
      .offset((p.page - 1) * pageSize),
    db.select({ n: count() }).from(table).where(cond),
  ]);
  return {
    columns: visible.map(([key, c]) => ({ key, name: c.name, type: String(c.dataType) })),
    hidden: hidden.map((k) => columns.find(([key]) => key === k)?.[1].name ?? k),
    rows: rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cell(v)])) as Record<string, Cell>),
    total: total?.n ?? 0,
    pageSize,
  };
}
