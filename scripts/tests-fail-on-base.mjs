#!/usr/bin/env node
/**
 * Run new tests against the previous product code.
 * Exit 0 when those tests fail, or when no test files changed.
 * Exit 1 when a new test passes on the previous code.
 * Exit 2 when the runner cannot produce a result.
 *
 * Fixture, with no git and no Docker:
 *   node scripts/tests-fail-on-base.mjs --fixture <dir>
 *   <dir>/tests/*.test.mjs are node:test files. They import the previous code
 *   from <dir>/old/. The fixture succeeds only when every new test fails.
 *
 * Pull request, from the repository root:
 *   node scripts/tests-fail-on-base.mjs --base origin/main
 *   Changed tests under tests/ run against the tree at that git ref.
 */

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";

function childEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of Object.keys(env)) {
    if (key.startsWith("NODE_TEST_") || key === "NODE_OPTIONS" || key === "NODE_CHANNEL_FD") delete env[key];
  }
  return env;
}

function failUsage(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

function parseArgs(argv) {
  let fixture = null;
  let base = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--fixture" || arg === "--base") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) failUsage(`missing ${arg} value`);
      if (arg === "--fixture") fixture = value;
      else base = value;
      index += 1;
      continue;
    }
    failUsage(`unknown argument: ${arg}`);
  }
  if (!fixture && !base) failUsage("pass --fixture <dir> or --base <git-ref>");
  if (fixture && base) failUsage("pass only one of --fixture or --base");
  return { fixture, base };
}

function walk(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...walk(path));
    else found.push(path);
  }
  return found;
}

function tapCount(output, label) {
  const matches = [...output.matchAll(new RegExp(`^# ${label} (\\d+)$`, "gm"))];
  if (matches.length === 0) return null;
  return Number(matches[matches.length - 1][1]);
}

function runFixture(fixtureDir) {
  const testsDir = join(fixtureDir, "tests");
  let files = [];
  try {
    files = walk(testsDir).filter((file) => file.endsWith(".test.mjs"));
  } catch (error) {
    process.stderr.write(`${error}\n`);
    return 2;
  }
  if (files.length === 0) {
    process.stdout.write("fixture has no tests\n");
    return 2;
  }

  let sawFailure = false;
  for (const file of files) {
    const shown = relative(fixtureDir, file) || basename(file);
    const result = spawnSync(process.execPath, ["--test", "--test-reporter=tap", file], {
      cwd: fixtureDir,
      encoding: "utf8",
      env: childEnv(),
      timeout: 20000,
      windowsHide: true,
    });
    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.replace(/\r/g, "");
    if (result.error || result.status === null) {
      process.stderr.write(output);
      process.stdout.write("runner did not report tap results\n");
      return 2;
    }
    const pass = tapCount(output, "pass");
    const fail = tapCount(output, "fail");
    if (pass === null || fail === null) {
      process.stderr.write(output);
      process.stdout.write("runner did not report tap results\n");
      return 2;
    }
    if (pass > 0) {
      process.stderr.write(output);
      process.stdout.write(`rejected: ${shown} passed on the old code\n`);
      return 1;
    }
    if (fail > 0) {
      sawFailure = true;
      continue;
    }
    process.stderr.write(output);
    process.stdout.write(`rejected: ${shown} passed on the old code\n`);
    return 1;
  }

  if (!sawFailure) {
    process.stdout.write("rejected: new test passed on the old code\n");
    return 1;
  }
  process.stdout.write("accepted: new test failed on the old code\n");
  return 0;
}

function isPythonTest(path) {
  const name = path.replaceAll("\\", "/");
  return /(?:^|\/)test_[^/]+\.py$/.test(name) || /(?:^|\/)[^/]+_test\.py$/.test(name);
}

function gitLines(root, args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || "git failed\n");
    process.exit(2);
  }
  return result.stdout.replace(/\r/g, "").split("\n").map((line) => line.trim()).filter(Boolean);
}

function extractBase(root, base, dest) {
  const archive = spawnSync("git", ["archive", "--format=tar", base], {
    cwd: root,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (archive.status !== 0) {
    process.stderr.write((archive.stderr || Buffer.from("")).toString());
    process.exit(2);
  }
  const extracted = spawnSync("tar", ["-x", "-C", dest, "-f", "-"], {
    input: archive.stdout,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (extracted.status !== 0) {
    process.stderr.write((extracted.stderr || Buffer.from("")).toString());
    process.exit(2);
  }
}

function runGit(root, base) {
  const changed = gitLines(root, [
    "diff",
    "--name-only",
    "--diff-filter=ACMR",
    `${base}...HEAD`,
    "--",
    "tests",
  ]).map((path) => path.replaceAll("\\", "/"));
  const testFiles = changed.filter(isPythonTest);
  if (testFiles.length === 0) {
    process.stdout.write("accepted: no new or changed tests\n");
    return 0;
  }

  const work = mkdtempSync(join(tmpdir(), "tests-fail-on-base-"));
  try {
    extractBase(root, base, work);
    for (const path of changed) {
      const target = join(work, path);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(root, path), target);
    }

    let sawFailure = false;
    for (const path of testFiles) {
      const moduleName = path.replace(/\.py$/, "").split("/").join(".");
      const result = spawnSync("python", ["-m", "unittest", "-v", moduleName], {
        cwd: work,
        encoding: "utf8",
        env: childEnv({ PYTHONPATH: join(work, "src") }),
        timeout: 60000,
        windowsHide: true,
      });
      const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.replace(/\r/g, "");
      if (result.error || result.status === null) {
        process.stderr.write(output || String(result.error));
        process.stdout.write("runner did not report unittest results\n");
        return 2;
      }
      const passedLines = output.split("\n").filter((line) => / \.\.\. ok$/.test(line));
      if (result.status === 0 || passedLines.length > 0) {
        process.stderr.write(output);
        process.stdout.write(`rejected: ${path} passed on the old code\n`);
        return 1;
      }
      sawFailure = true;
    }

    if (!sawFailure) {
      process.stdout.write("rejected: new test passed on the old code\n");
      return 1;
    }
    process.stdout.write("accepted: new test failed on the old code\n");
    return 0;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const { fixture, base } = parseArgs(process.argv.slice(2));
const code = fixture ? runFixture(resolve(fixture)) : runGit(process.cwd(), base);
process.exit(code);
