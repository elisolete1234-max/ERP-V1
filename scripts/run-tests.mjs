import { spawnSync } from "node:child_process";
import path from "node:path";

function printChunk(text) {
  if (!text) {
    return;
  }

  process.stdout.write(text);
  if (!text.endsWith("\n")) {
    process.stdout.write("\n");
  }
}

function run(command, args) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    shell: false,
  });

  if (result.error) {
    throw result.error;
  }

  printChunk(result.stdout);
  printChunk(result.stderr);

  return result;
}

const tscResult = run(process.execPath, [
  path.join(process.cwd(), "node_modules", "typescript", "bin", "tsc"),
  "-p",
  "tsconfig.tests.json",
]);

if (typeof tscResult.status === "number" && tscResult.status !== 0) {
  process.exit(tscResult.status);
}

process.env.ELI_TEST_DATABASE = "1";
for (const key of Object.keys(process.env)) {
  if (key.startsWith("SMTP_")) delete process.env[key];
}
// Bound native SQLite process lifetime on Windows, partitioning by test title.
const groups = process.platform === "win32"
  ? [["--test-name-pattern=^[a-d]"], ["--test-name-pattern=^[e-h]"],
     ["--test-name-pattern=^[i-o]"], ["--test-name-pattern=^[p-s]"],
     ["--test-skip-pattern=^[a-s]"]]
  : [[]];
for (const group of groups) {
  const result = run(process.execPath, [
    "--require",
    path.join(process.cwd(), ".test-dist", "tests", "register-path-alias.js"),
    "--test",
    ...group,
    "--test-isolation=none",
    "--max-old-space-size=2048",
    "--max-semi-space-size=64",
    ".test-dist/tests/erp-flow.test.js",
  ]);
  if (result.status !== 0) {
    console.error("Node test process stopped", result.status, result.signal);
    process.exit(result.status ?? 1);
  }
}
