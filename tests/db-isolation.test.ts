import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite.ts";
import { verifyWorkspaceAccess, AuthError } from "../src/lib/auth/rbac.ts";
import { generateId, hashPassword } from "../src/lib/security/crypto.ts";

test("SQLite schema and cross-workspace isolation enforcement", () => {
  const tmpFile = path.join(os.tmpdir(), `arc-test-${Date.now()}.db`);
  process.env.ARC_SQLITE_PATH = tmpFile;
  resetDbForTesting();

  try {
    const db = getDb();
    const userA = generateId();
    const userB = generateId();
    const wsA = generateId();
    const wsB = generateId();

    db.prepare(
      "INSERT INTO users (id, email, full_name, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userA, "a@test.local", "User A", hashPassword("Password123!"));
    db.prepare(
      "INSERT INTO users (id, email, full_name, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userB, "b@test.local", "User B", hashPassword("Password123!"));

    db.prepare(
      "INSERT INTO workspaces (id, name, slug, owner_id) VALUES (?, ?, ?, ?)"
    ).run(wsA, "Workspace A", `ws-a-${userA.slice(0, 6)}`, userA);
    db.prepare(
      "INSERT INTO workspaces (id, name, slug, owner_id) VALUES (?, ?, ?, ?)"
    ).run(wsB, "Workspace B", `ws-b-${userB.slice(0, 6)}`, userB);

    db.prepare(
      "INSERT INTO workspace_members (id, workspace_id, user_id, role) VALUES (?, ?, ?, 'owner')"
    ).run(generateId(), wsA, userA);
    db.prepare(
      "INSERT INTO workspace_members (id, workspace_id, user_id, role) VALUES (?, ?, ?, 'viewer')"
    ).run(generateId(), wsB, userB);

    // User A can access Workspace A as owner
    const accessA = verifyWorkspaceAccess(userA, wsA, ["owner", "admin"]);
    assert.equal(accessA.role, "owner");

    // User A cannot access Workspace B
    assert.throws(() => verifyWorkspaceAccess(userA, wsB), AuthError);

    // Viewer User B cannot perform owner/developer action in Workspace B
    assert.throws(() => verifyWorkspaceAccess(userB, wsB, ["owner", "developer"]), AuthError);
  } finally {
    resetDbForTesting();
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    delete process.env.ARC_SQLITE_PATH;
  }
});
