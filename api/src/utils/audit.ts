import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";

export async function logAudit(params: {
  entityType: string;
  entityId: string;
  action: AuditAction;
  userId: string;
  before?: unknown;
  after?: unknown;
}) {
  await prisma.auditLog.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      userId: params.userId,
      before: params.before as any,
      after: params.after as any,
    },
  });
}
