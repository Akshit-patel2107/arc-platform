#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const IGNORED_PATH_PATTERNS = [
  /(^|[\\/])\.git([\\/]|$)/i,
  /(^|[\\/])node_modules([\\/]|$)/i,
  /(^|[\\/])\.next([\\/]|$)/i,
  /(^|[\\/])out([\\/]|$)/i,
  /(^|[\\/])\.arc-data([\\/]|$)/i,
  /(^|[\\/])\.env(\..*)?$/i,
  /\.log$/i,
  /\.tsbuildinfo$/i,
  /\.db(-shm|-wal)?$/i,
  /\.sqlite.*$/i,
  /(^|[\\/])\.DS_Store$/i,
  /(^|[\\/])Thumbs\.db$/i,
  /\.tmp$/i,
  /(^|[\\/])~\$/i,
];

const SENSITIVE_FILE_PATTERNS = [
  /(^|[\\/])\.env(\..+)?$/i,
  /service[-_]?account.*\.json$/i,
  /credentials.*\.json$/i,
  /\.(pem|key|p12|pfx)$/i,
  /\.(db|db-shm|db-wal|sqlite|sqlite3)$/i,
];

const WINDOWS_GIT_CANDIDATES = [
  "C:\\Program Files\\Git\\cmd\\git.exe",
  "C:\\Program Files\\Git\\bin\\git.exe",
  "C:\\Program Files (x86)\\Git\\cmd\\git.exe",
];

/**
 * Resolves a working git binary path, checking PATH first and common Windows install locations.
 */
export function resolveGitBinary() {
  const pathCheck = spawnSync("git", ["--version"], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (pathCheck.status === 0) {
    return "git";
  }

  for (const candidate of WINDOWS_GIT_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    "Git executable not found in PATH or standard Windows install directories."
  );
}

/**
 * Returns true if a relative path should be ignored by the file watcher.
 */
export function shouldIgnorePath(relPath) {
  if (!relPath) return true;
  const normalized = String(relPath).replace(/\\/g, "/");
  return IGNORED_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Parses `git status --porcelain -uall` output into normalized file entries.
 * @param {string} output
 * @returns {Array<{ status: string; filePath: string }>}
 */
export function parsePorcelainStatus(output) {
  if (!output || !output.trim()) return [];
  const entries = [];

  for (const line of output.split(/\r?\n/)) {
    if (!line || line.length < 4) continue;
    const status = line.slice(0, 2);
    let rawPath = line.slice(3).trim();

    if (rawPath.includes(" -> ")) {
      rawPath = rawPath.split(" -> ").pop() ?? rawPath;
    }
    if (rawPath.startsWith('"') && rawPath.endsWith('"')) {
      rawPath = rawPath.slice(1, -1);
    }

    entries.push({
      status: status.trim() || "M",
      filePath: rawPath.replace(/\\/g, "/"),
    });
  }

  return entries;
}

/**
 * Detects sensitive files that must never be auto-committed to GitHub.
 * @param {Array<{ status: string; filePath: string }>} entries
 * @returns {Array<{ status: string; filePath: string }>}
 */
export function findSensitiveFiles(entries) {
  return entries.filter((entry) => {
    // Allow .env.example while blocking .env, .env.local, .env.production, etc.
    if (/\.env\.example$/i.test(entry.filePath)) {
      return false;
    }
    return SENSITIVE_FILE_PATTERNS.some((pattern) =>
      pattern.test(entry.filePath)
    );
  });
}

/**
 * Generates a concise, readable commit message summarizing changed files and timestamp.
 * @param {Array<{ status: string; filePath: string }>} entries
 * @param {Date} [now]
 * @returns {string}
 */
export function buildCommitMessage(entries, now = new Date()) {
  const uniqueFiles = [...new Set(entries.map((e) => e.filePath))];
  const preview = uniqueFiles.slice(0, 3).join(", ");
  const extraCount = uniqueFiles.length - 3;
  const suffix = extraCount > 0 ? ` (+${extraCount} more)` : "";
  const stamp = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";

  if (!preview) {
    return `chore(auto): sync site updates [${stamp}]`;
  }
  return `chore(auto): update ${preview}${suffix} [${stamp}]`;
}

function runGit(gitBin, cwd, args, { preserveLeadingSpace = false } = {}) {
  const out = execFileSync(gitBin, args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return preserveLeadingSpace ? out.trimEnd() : out.trim();
}

function getCurrentBranch(gitBin, cwd) {
  try {
    const out = runGit(gitBin, cwd, ["symbolic-ref", "--short", "HEAD"]);
    if (out) return out;
  } catch {
    // Detached HEAD or fallback
  }
  return runGit(gitBin, cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
}

function getAheadCommitCount(gitBin, cwd) {
  try {
    const out = runGit(gitBin, cwd, ["rev-list", "--count", "@{u}..HEAD"]);
    return Number.parseInt(out, 10) || 0;
  } catch {
    return 0;
  }
}

function hasRemoteOrigin(gitBin, cwd) {
  try {
    const remotes = runGit(gitBin, cwd, ["remote"]);
    return remotes.split(/\r?\n/).includes("origin");
  } catch {
    return false;
  }
}

/**
 * Stages, commits, and pushes any uncommitted site changes if safe to do so.
 * @param {Object} [options]
 * @param {string} [options.cwd]
 * @param {boolean} [options.dryRun]
 * @param {boolean} [options.push]
 * @param {string} [options.message]
 * @param {string} [options.gitBin]
 * @param {{ log: (...args: unknown[]) => void }} [options.logger]
 */
export function syncOnce({
  cwd = process.cwd(),
  dryRun = false,
  push = true,
  message = "",
  gitBin = resolveGitBinary(),
  logger = console,
} = {}) {
  const rawStatus = runGit(gitBin, cwd, ["status", "--porcelain", "-uall"], {
    preserveLeadingSpace: true,
  });
  const entries = parsePorcelainStatus(rawStatus);

  const sensitive = findSensitiveFiles(entries);
  if (sensitive.length > 0) {
    const list = sensitive.map((s) => s.filePath).join(", ");
    throw new Error(
      `Refusing to auto-commit sensitive files (${list}). Add them to .gitignore or remove them first.`
    );
  }

  const branch = getCurrentBranch(gitBin, cwd);
  const commitMessage = message.trim() || buildCommitMessage(entries);

  if (entries.length === 0) {
    const ahead = getAheadCommitCount(gitBin, cwd);
    if (push && ahead > 0 && hasRemoteOrigin(gitBin, cwd) && !dryRun) {
      logger.log(`[arc-git-sync] Pushing ${ahead} existing commit(s) to origin/${branch}...`);
      runGit(gitBin, cwd, ["push", "origin", branch]);
      return {
        changed: false,
        committed: false,
        pushed: true,
        aheadPushed: ahead,
        branch,
        files: [],
      };
    }

    return {
      changed: false,
      committed: false,
      pushed: false,
      branch,
      files: [],
    };
  }

  const files = entries.map((e) => e.filePath);

  if (dryRun) {
    logger.log(`[arc-git-sync] [dry-run] Would commit ${files.length} file(s): "${commitMessage}"`);
    return {
      changed: true,
      committed: false,
      pushed: false,
      dryRun: true,
      branch,
      files,
      commitMessage,
    };
  }

  runGit(gitBin, cwd, ["add", "-A"]);

  const staged = runGit(gitBin, cwd, ["diff", "--cached", "--name-only"]);
  if (!staged) {
    return {
      changed: false,
      committed: false,
      pushed: false,
      branch,
      files: [],
    };
  }

  runGit(gitBin, cwd, ["commit", "-m", commitMessage]);
  logger.log(`[arc-git-sync] Committed ${files.length} file(s) on ${branch}: ${commitMessage}`);

  let pushed = false;
  if (push && hasRemoteOrigin(gitBin, cwd)) {
    try {
      runGit(gitBin, cwd, ["push", "-u", "origin", branch]);
      pushed = true;
      logger.log(`[arc-git-sync] Pushed to GitHub (origin/${branch}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/fetch first|non-fast-forward|Updates were rejected/i.test(msg)) {
        logger.log(`[arc-git-sync] Remote has newer commits; rebasing and retrying push...`);
        runGit(gitBin, cwd, ["pull", "--rebase", "--autostash", "origin", branch]);
        runGit(gitBin, cwd, ["push", "-u", "origin", branch]);
        pushed = true;
        logger.log(`[arc-git-sync] Rebased and pushed to GitHub (origin/${branch}).`);
      } else {
        throw err;
      }
    }
  }

  return {
    changed: true,
    committed: true,
    pushed,
    branch,
    files,
    commitMessage,
  };
}

function parseCliArgs(argv) {
  const args = {
    once: false,
    watch: true,
    dryRun: false,
    push: true,
    debounceMs: 6000,
    message: "",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--once") {
      args.once = true;
      args.watch = false;
    } else if (token === "--watch") {
      args.watch = true;
      args.once = false;
    } else if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--no-push") {
      args.push = false;
    } else if (token === "--debounce" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(parsed) && parsed >= 500) {
        args.debounceMs = parsed;
      }
      i += 1;
    } else if (token === "--message" && argv[i + 1]) {
      args.message = argv[i + 1];
      i += 1;
    }
  }

  return args;
}

function startWatchMode(options) {
  const cwd = process.cwd();
  const gitBin = resolveGitBinary();
  let timer = null;
  let syncing = false;
  let pendingAfterSync = false;

  console.log("==================================================");
  console.log("  ARC GitHub Auto-Sync Watcher");
  console.log(`  Folder   : ${cwd}`);
  console.log(`  Debounce : ${options.debounceMs / 1000}s after last edit`);
  console.log(`  Mode     : ${options.dryRun ? "Dry Run" : options.push ? "Auto Commit & Push" : "Local Auto Commit Only"}`);
  console.log("  Press Ctrl+C to stop.");
  console.log("==================================================");

  const executeSync = () => {
    if (syncing) {
      pendingAfterSync = true;
      return;
    }
    syncing = true;
    try {
      const result = syncOnce({
        cwd,
        dryRun: options.dryRun,
        push: options.push,
        gitBin,
      });
      if (!result.changed && !result.pushed) {
        // Stay quiet when clean during periodic checks
      }
    } catch (err) {
      console.error(
        `[arc-git-sync] Error: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      syncing = false;
      if (pendingAfterSync) {
        pendingAfterSync = false;
        scheduleSync("pending edits");
      }
    }
  };

  const scheduleSync = (reason) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      console.log(`[arc-git-sync] Change detected (${reason}). Syncing...`);
      executeSync();
    }, options.debounceMs);
  };

  // Run an initial check on startup so pending changes get synced immediately
  executeSync();

  const watcher = fs.watch(cwd, { recursive: true }, (_eventType, filename) => {
    if (!filename || shouldIgnorePath(filename)) return;
    scheduleSync(String(filename).replace(/\\/g, "/"));
  });

  // Safety fallback poll every 30s in case external tools bypass fs.watch events
  const pollTimer = setInterval(() => {
    executeSync();
  }, 30000);

  const shutdown = () => {
    if (timer) clearTimeout(timer);
    clearInterval(pollTimer);
    watcher.close();
    console.log("\n[arc-git-sync] Stopped watching.");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.once) {
    try {
      const res = syncOnce({
        cwd: process.cwd(),
        dryRun: args.dryRun,
        push: args.push,
        message: args.message,
      });
      if (!res.changed && !res.pushed) {
        console.log("[arc-git-sync] Working tree is already clean and up to date with GitHub.");
      }
    } catch (err) {
      console.error(
        `[arc-git-sync] Failed: ${err instanceof Error ? err.message : String(err)}`
      );
      process.exit(1);
    }
  } else {
    startWatchMode(args);
  }
}
