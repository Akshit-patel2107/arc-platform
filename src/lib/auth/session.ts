import { cookies } from "next/headers";
import { getDb } from "@/lib/db/sqlite";
import { verifySessionToken } from "@/lib/security/crypto";
import type { UserRecord, WorkspaceRecord, WorkspaceRole } from "@/lib/db/types";
import { AuthError, verifyWorkspaceAccess } from "./rbac";

export { AuthError, verifyWorkspaceAccess };

export const SESSION_COOKIE_NAME = "arc_session";
export const WORKSPACE_COOKIE_NAME = "arc_workspace";

export interface AuthContext {
  user: Omit<UserRecord, "password_hash">;
  workspace: WorkspaceRecord;
  role: WorkspaceRole;
  workspaces: Array<WorkspaceRecord & { role: WorkspaceRole }>;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const db = getDb();
  const userRow = db
    .prepare(
      `SELECT id, email, full_name, role_title, onboarding_completed, firebase_uid, photo_url, auth_provider, email_verified, created_at, updated_at
       FROM users WHERE id = ?`
    )
    .get(payload.userId) as
    | (Omit<UserRecord, "password_hash"> & {
        firebase_uid?: string | null;
        photo_url?: string | null;
        auth_provider?: string;
        email_verified?: number;
      })
    | undefined;

  if (!userRow) return null;

  const requireVerified =
    process.env.NEXT_PUBLIC_ARC_REQUIRE_EMAIL_VERIFIED !== "false";
  if (requireVerified && userRow.firebase_uid && userRow.email_verified === 0) {
    return null;
  }

  const memberWorkspaces = db
    .prepare(
      `SELECT w.*, wm.role as role
       FROM workspaces w
       JOIN workspace_members wm ON wm.workspace_id = w.id
       WHERE wm.user_id = ?
       ORDER BY w.created_at ASC`
    )
    .all(userRow.id) as unknown as Array<WorkspaceRecord & { role: WorkspaceRole }>;

  if (memberWorkspaces.length === 0) return null;

  const preferredWsId = cookieStore.get(WORKSPACE_COOKIE_NAME)?.value;
  const active =
    memberWorkspaces.find((w) => w.id === preferredWsId) ?? memberWorkspaces[0];

  const { role, ...workspaceOnly } = active;
  return {
    user: { ...userRow },
    workspace: { ...workspaceOnly },
    role,
    workspaces: memberWorkspaces.map((w) => ({ ...w })),
  };
}

export async function requireAuthContext(
  allowedRoles?: WorkspaceRole[]
): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new AuthError("Authentication required.", 401);
  }
  if (allowedRoles && !allowedRoles.includes(ctx.role)) {
    throw new AuthError(
      `Insufficient workspace permissions. Required role: ${allowedRoles.join(", ")}.`,
      403
    );
  }
  return ctx;
}
