import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { execFileMock } = vi.hoisted(() => ({ execFileMock: vi.fn() }));
vi.mock("node:child_process", () => ({ execFile: execFileMock }));

import {
  createTemporarySnapshot,
  restoreDatabase,
  restoreWithSafetyBackup,
} from "@/lib/backup";

type ExecCallback = (
  error: Error | null,
  stdout: string,
  stderr: string,
) => void;

const SECRET_URL =
  "postgresql://statisfy:SUPERSECRET@db.internal:5432/statisfy?schema=public&sslmode=require";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DATABASE_URL = SECRET_URL;
});

describe("backup — assainissement des erreurs pg", () => {
  it("ne divulgue ni le mot de passe ni l'URL quand pg_dump échoue", async () => {
    execFileMock.mockImplementation(
      (
        _cmd: string,
        args: readonly string[],
        _opts: unknown,
        cb: ExecCallback,
      ) => {
        cb(new Error(`Command failed: pg_dump ${args.join(" ")}`), "", "boom");
      },
    );

    let message = "";
    try {
      await createTemporarySnapshot();
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toMatch(/pg_dump a échoué/);
    expect(message).not.toContain("SUPERSECRET");
    expect(message).not.toContain("postgresql://");
    expect(JSON.stringify(execFileMock.mock.calls[0][1])).not.toContain(
      "SUPERSECRET",
    );
  });

  it("passe la connexion par l'environnement et non par les arguments", async () => {
    execFileMock.mockImplementation(
      (
        _cmd: string,
        _args: readonly string[],
        _opts: unknown,
        cb: ExecCallback,
      ) => cb(null, "", ""),
    );
    const snapshot = await createTemporarySnapshot();
    snapshot.dispose();
    const first = execFileMock.mock.calls[0];
    expect(first[0]).toBe("pg_dump");
    expect(JSON.stringify(first[1])).not.toContain("SUPERSECRET");
    expect(JSON.stringify(first[1])).not.toContain("postgresql://");
    const opts = first[2] as { env?: NodeJS.ProcessEnv };
    expect(opts.env?.PGPASSWORD).toBe("SUPERSECRET");
    expect(opts.env?.PGSSLMODE).toBe("require");
  });

  it("masque l'URL dans les erreurs de pg_restore", async () => {
    execFileMock.mockImplementation(
      (
        _cmd: string,
        args: readonly string[],
        _opts: unknown,
        cb: ExecCallback,
      ) => {
        cb(
          new Error(`Command failed: pg_restore ${args.join(" ")}`),
          "",
          "boom",
        );
      },
    );
    const file = path.join(os.tmpdir(), `statisfy-test-${Date.now()}.dump`);
    fs.writeFileSync(file, "dump");
    try {
      let message = "";
      try {
        await restoreDatabase(file);
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toMatch(/pg_restore a échoué/);
      expect(message).not.toContain("SUPERSECRET");
      expect(message).not.toContain("postgresql://");
    } finally {
      fs.rmSync(file, { force: true });
    }
  });
});

describe("restoreWithSafetyBackup", () => {
  it("n'écrase pas la base si la sauvegarde préalable échoue", async () => {
    const dump = path.join(os.tmpdir(), `statisfy-restore-${Date.now()}.dump`);
    fs.writeFileSync(dump, "dump");
    execFileMock.mockImplementation(
      (
        cmd: string,
        args: readonly string[],
        _opts: unknown,
        cb: ExecCallback,
      ) => {
        if (cmd === "pg_dump") {
          cb(
            new Error(`Command failed: pg_dump ${args.join(" ")}`),
            "",
            "boom",
          );
        } else {
          cb(null, "", "");
        }
      },
    );
    try {
      await expect(restoreWithSafetyBackup(dump)).rejects.toThrow(
        /pg_dump a échoué/,
      );
      const called = execFileMock.mock.calls.map((call) => call[0]);
      expect(called).not.toContain("pg_restore");
    } finally {
      fs.rmSync(dump, { force: true });
    }
  });

  it("restaure après une sauvegarde réussie", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "statisfy-backup-"));
    const dump = path.join(os.tmpdir(), `statisfy-restore-${Date.now()}.dump`);
    fs.writeFileSync(dump, "dump");
    process.env.BACKUP_DIR = dir;
    execFileMock.mockImplementation(
      (
        _cmd: string,
        _args: readonly string[],
        _opts: unknown,
        cb: ExecCallback,
      ) => cb(null, "", ""),
    );
    try {
      const result = await restoreWithSafetyBackup(dump);
      expect(result.file).toMatch(/^statisfy-.*\.dump$/);
      const called = execFileMock.mock.calls.map((call) => call[0]);
      expect(called).toEqual(["pg_dump", "pg_restore", "pg_restore"]);
    } finally {
      delete process.env.BACKUP_DIR;
      fs.rmSync(dump, { force: true });
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
