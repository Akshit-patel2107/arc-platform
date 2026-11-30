import { getDb } from "../db/sqlite.ts";
import type { WorkspaceMemberRecord, WorkspaceRole } from "../db/types.ts";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export function verifyWorkspaceAccess(
  userId: string,
  workspaceId: string,
  allowedRoles?: WorkspaceRole[]
): WorkspaceMemberRecord {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM workspace_members WHERE workspace_id = ? AND user_id = ?`
    )
    .get(workspaceId, userId) as WorkspaceMemberRecord | undefined;

  if (!row) {
    throw new AuthError("Workspace access denied.", 403);
  }
  if (allowedRoles && !allowedRoles.includes(row.role)) {
    throw new AuthError("Insufficient workspace permissions.", 403);
  }
  return row;
}
