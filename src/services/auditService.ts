import { prisma } from "../config/database";
import type { AuditLogEntry } from "../types";

export async function logAudit(entry: AuditLogEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        oldValues: entry.oldValues as object | undefined,
        newValues: entry.newValues as object | undefined,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
        requestId: entry.requestId ?? null,
      },
    });
  } catch (err) {
    // Audit failure must never break business operations
    console.error("[AuditService] Failed to write audit log:", err);
  }
}
