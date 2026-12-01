// Append-only log of admin actions (and security events), shown in the admin under "Audit log".
import { getDb, schema } from "./db";

export interface AuditEntry {
  actorId: string | null;
  actorRole?: "superadmin" | "customer" | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  impersonatedUserId?: string | null;
}

export async function audit(e: AuditEntry): Promise<void> {
  const db = await getDb();
  await db.insert(schema.auditLog).values({
    actorId: e.actorId,
    actorRole: e.actorRole ?? null,
    action: e.action,
    targetType: e.targetType ?? null,
    targetId: e.targetId ?? null,
    metadata: e.metadata ?? null,
    ip: e.ip ?? null,
    impersonatedUserId: e.impersonatedUserId ?? null,
  });
}
