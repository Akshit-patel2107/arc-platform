import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  buildCommitMessage,
  findSensitiveFiles,
  parsePorcelainStatus,
  resolveGitBinary,
  shouldIgnorePath,
  syncOnce,
} from "../scripts/auto-commit.mjs";

const silentLogger = { log() {} };

test("shouldIgnorePath skips build caches, secrets, and databases", () => {
  assert.equal(shouldIgnorePath(".git/index"), true);
  assert.equal(shouldIgnorePath("node_modules/next/package.json"), true);
  assert.equal(shouldIgnorePath(".next/server/app.js"), true);
  assert.equal(shouldIgnorePath(".arc-data/arc.db"), true);
  assert.equal(shouldIgnorePath(".env.local"), true);
  assert.equal(shouldIgnorePath("tsconfig.tsbuildinfo"), true);
  assert.equal(shouldIgnorePath("src/app/page.tsx"), false);
  assert.equal(shouldIgnorePath("README.md"), false);
});

test("parsePorcelainStatus and findSensitiveFiles block secrets while allowing .env.example", () => {
  const entries = parsePorcelainStatus(
    " M src/app/page.tsx\n?? .env.local\n?? .env.example\n?? keys/prod.pem\n"
  );
  assert.equal(entries.length, 4);

  const blocked = findSensitiveFiles(entries).map((e) => e.filePath);
  assert.deepEqual(blocked, [".env.local", "keys/prod.pem"]);
});

test("buildCommitMessage summarizes files concisely with timestamp", () => {
  const msg = buildCommitMessage(
    [
      { status: "M", filePath: "src/app/page.tsx" },
      { status: "M", filePath: "src/app/login/page.tsx" },
      { status: "A", filePath: "README.md" },
      { status: "M", filePath: "package.json" },
    ],
    new Date("2026-11-30T11:30:00.000Z")
  );
  assert.equal(
    msg,
    "chore(auto): update src/app/page.tsx, src/app/login/page.tsx, README.md (+1 more) [2026-11-30 11:30 UTC]"
  );
});

test("syncOnce commits clean changes, skips clean trees, and blocks sensitive files", () => {
  const gitBin = resolveGitBinary();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "arc-autosync-"));

  try {
    execFileSync(gitBin, ["init", "-b", "main"], { cwd: workDir, windowsHide: true });
    execFileSync(gitBin, ["config", "user.name", "ARC Test"], { cwd: workDir, windowsHide: true });
    execFileSync(gitBin, ["config", "user.email", "arc-test@example.com"], { cwd: workDir, windowsHide: true });

    fs.writeFileSync(path.join(workDir, "site.txt"), "v1\n", "utf8");

    const dry = syncOnce({
      cwd: workDir,
      gitBin,
      dryRun: true,
      push: false,
      logger: silentLogger,
    });
    assert.equal(dry.changed, true);
    assert.equal(dry.committed, false);
    assert.equal(dry.dryRun, true);

    const first = syncOnce({
      cwd: workDir,
      gitBin,
      push: false,
      logger: silentLogger,
    });
    assert.equal(first.changed, true);
    assert.equal(first.committed, true);
    assert.equal(first.pushed, false);

    const logOut = execFileSync(gitBin, ["log", "-n", "1", "--pretty=%s"], {
      cwd: workDir,
      encoding: "utf8",
      windowsHide: true,
    }).trim();
    assert.match(logOut, /^chore\(auto\): update site\.txt/);

    const clean = syncOnce({
      cwd: workDir,
      gitBin,
      push: false,
      logger: silentLogger,
    });
    assert.equal(clean.changed, false);
    assert.equal(clean.committed, false);

    fs.writeFileSync(path.join(workDir, ".env.local"), "SECRET=123\n", "utf8");
    assert.throws(
      () => syncOnce({ cwd: workDir, gitBin, push: false, logger: silentLogger }),
      /Refusing to auto-commit sensitive files/
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
