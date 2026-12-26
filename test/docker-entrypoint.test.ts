import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(
  new URL("../docker-entrypoint.sh", import.meta.url),
);

function setupFakePrisma(options: { deployExit: number; drift: boolean }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "statisfy-entry-"));
  const bin = path.join(dir, "node_modules", ".bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(path.join(dir, "prisma"), { recursive: true });
  fs.writeFileSync(path.join(dir, "prisma", "schema.prisma"), "// test");
  const log = path.join(dir, "calls.log");
  const prisma = `#!/bin/sh
echo "$@" >> "${log}"
if [ "$1" = "migrate" ] && [ "$2" = "deploy" ]; then exit ${options.deployExit}; fi
if [ "$1" = "migrate" ] && [ "$2" = "diff" ]; then
  ${options.drift ? 'echo "[+] column extra"' : "true"}
  exit 0
fi
exit 0
`;
  fs.writeFileSync(path.join(bin, "prisma"), prisma, { mode: 0o755 });
  return { dir, log };
}

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

function runEntrypoint(dir: string, extraEnv: Record<string, string> = {}) {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH ?? "",
    PRISMA_CLI_DIR: dir,
    PORT: "3000",
    NODE_ENV: "test",
    ...extraEnv,
  };
  return spawnSync("sh", [SCRIPT], {
    cwd: dir,
    env,
    encoding: "utf8",
  });
}

describe("docker-entrypoint.sh", () => {
  it("échoue sans db push ni suppression de migrations quand migrate deploy échoue", () => {
    const { dir, log } = setupFakePrisma({ deployExit: 1, drift: false });
    dirs.push(dir);
    const result = runEntrypoint(dir);
    expect(result.status).not.toBe(0);
    const calls = fs.readFileSync(log, "utf8");
    expect(calls).toContain("migrate deploy");
    expect(calls).not.toContain("db push");
    expect(calls).not.toContain("migrate resolve");
  });

  it("échoue sur dérive de schéma sans db push", () => {
    const { dir, log } = setupFakePrisma({ deployExit: 0, drift: true });
    dirs.push(dir);
    const result = runEntrypoint(dir);
    expect(result.status).not.toBe(0);
    const calls = fs.readFileSync(log, "utf8");
    expect(calls).toContain("migrate diff");
    expect(calls).not.toContain("db push");
    expect(calls).not.toContain("migrate resolve");
  });

  it("ne passe pas DATABASE_URL en argument de psql/pg_dump", () => {
    const { dir, log } = setupFakePrisma({ deployExit: 0, drift: false });
    dirs.push(dir);
    fs.writeFileSync(path.join(dir, "server.js"), "process.exit(0);\n");
    const bin = path.join(dir, "fakebin");
    fs.mkdirSync(bin, { recursive: true });
    const psqlLog = path.join(dir, "psql.log");
    fs.writeFileSync(
      path.join(bin, "psql"),
      `#!/bin/sh\necho "$@" >> "${psqlLog}"\necho "f"\nexit 0\n`,
      { mode: 0o755 },
    );
    const result = runEntrypoint(dir, {
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      DATABASE_URL: "postgresql://statisfy:SUPERSECRET@localhost:5432/statisfy",
    });
    expect(result.status).toBe(0);
    const calls = fs.readFileSync(psqlLog, "utf8");
    expect(calls).toContain("-tAc");
    expect(calls).not.toContain("SUPERSECRET");
    expect(calls).not.toContain("postgresql://");
    expect(fs.readFileSync(log, "utf8")).toContain("migrate deploy");
  });
});
