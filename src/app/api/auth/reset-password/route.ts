import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId, hashPassword } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const rl = checkRateLimit(`reset:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many reset requests. Please try again later." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      action?: "request" | "confirm";
      email?: string;
      token?: string;
      newPassword?: string;
    };

    const db = getDb();

    if (body.action === "confirm") {
      if (!body.token || !body.newPassword || body.newPassword.length < 8) {
        return NextResponse.json(
          { error: "Valid reset token and a new password (min 8 characters) are required." },
          { status: 400 }
        );
      }

      const tokenHash = crypto.createHash("sha256").update(body.token).digest("hex");
      const resetRow = db
        .prepare(
          `SELECT * FROM password_resets
           WHERE token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')`
        )
        .get(tokenHash) as { id: string; user_id: string } | undefined;

      if (!resetRow) {
        return NextResponse.json(
          { error: "Reset token is invalid or has expired." },
          { status: 400 }
        );
      }

      db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
        hashPassword(body.newPassword),
        resetRow.user_id
      );
      db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(
        resetRow.id
      );

      writeAuditLog({
        workspaceId: null,
        userId: resetRow.user_id,
        action: "user.password_reset_completed",
        resourceType: "user",
        resourceId: resetRow.user_id,
        ipAddress: ip,
      });

      return NextResponse.json({ message: "Password updated successfully. You can now sign in." });
    }

    // Request reset token
    const email = (body.email ?? "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Email address is required." }, { status: 400 });
    }

    const user = db.prepare("SELECT id, email FROM users WHERE email = ?").get(email) as
      | { id: string; email: string }
      | undefined;

    if (!user) {
      return NextResponse.json({
        message: "If an account exists for that email, a password reset instruction has been prepared.",
      });
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`
    ).run(generateId(), user.id, tokenHash, expiresAt);

    writeAuditLog({
      workspaceId: null,
      userId: user.id,
      action: "user.password_reset_requested",
      resourceType: "user",
      resourceId: user.id,
      ipAddress: ip,
    });

    // In local mode without SMTP, surface token ONLY when running on localhost/non-production
    const isLocalMode = process.env.NODE_ENV !== "production";
    return NextResponse.json({
      message: isLocalMode
        ? "Local mode: no email server configured. Use the one-time reset token below within 30 minutes."
        : "If an account exists for that email, a password reset link has been sent.",
      localResetToken: isLocalMode ? rawToken : undefined,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
