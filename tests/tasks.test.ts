import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite.ts";
import { generateId, hashPassword } from "../src/lib/security/crypto.ts";

test("agent_tasks schema persists workspace objectives and stages", () => {
  const tmpFile = path.join(os.tmpdir(), `arc-tasks-${Date.now()}.db`);
  process.env.ARC_SQLITE_PATH = tmpFile;
  resetDbForTesting();

  try {
    const db = getDb();
    const userId = generateId();
    const wsId = generateId();
    const taskId = generateId();

    db.prepare(
      "INSERT INTO users (id, email, full_name, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "exec@arc.local", "Exec User", hashPassword("Password123!"));

    db.prepare(
      "INSERT INTO workspaces (id, name, slug, owner_id) VALUES (?, ?, ?, ?)"
    ).run(wsId, "Exec Workspace", `exec-${wsId.slice(0, 6)}`, userId);

    const stages = [
      { id: "01", label: "Understanding objective", status: "completed" },
      { id: "02", label: "Building execution plan", status: "completed" },
    ];

    db.prepare(
      `INSERT INTO agent_tasks (id, workspace_id, title, objective, status, assigned_agents_json, stages_json, created_by)
       VALUES (?, ?, ?, ?, 'completed', ?, ?, ?)`
    ).run(
      taskId,
      wsId,
      "Market Opportunity Brief",
      "Research market opportunity for ARC.",
      JSON.stringify(["Executive Agent", "Research Agent"]),
      JSON.stringify(stages),
      userId
    );

    const row = db
      .prepare("SELECT * FROM agent_tasks WHERE id = ? AND workspace_id = ?")
      .get(taskId, wsId) as { title: string; status: string; stages_json: string };

    assert.equal(row.title, "Market Opportunity Brief");
    assert.equal(row.status, "completed");
    assert.equal(JSON.parse(row.stages_json).length, 2);
  } finally {
    resetDbForTesting();
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    delete process.env.ARC_SQLITE_PATH;
  }
});
