# Correctifs Critical de l'audit 2026-12-26 — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger les 4 problèmes Critical de l'audit complet : fuite de `DATABASE_URL` dans les erreurs pg, fallback destructif de l'entrypoint Docker, restauration sans sauvegarde préalable garantie, et fraîcheur non fiable des agrégats quotidiens (fuseau / import interrompu).

**Architecture:** (1) Les commandes `pg_dump`/`pg_restore` reçoivent la connexion par variables d'environnement et leurs erreurs sont assainies ; (2) la restauration passe par un helper unique qui échoue si la sauvegarde de sécurité échoue ; (3) l'entrypoint échoue proprement au lieu de lancer `db push`/`DELETE _prisma_migrations` ; (4) une table `UserStatsState` (fuseau + drapeau `stale` + `computedAt`) trace la validité des agrégats, marquée `stale` avant toute mutation et remise à jour dans la même transaction que la reconstruction.

**Tech Stack:** Next.js 16 App Router, TypeScript strict, Prisma 7 / PostgreSQL 18, Vitest 5, shell POSIX (`/bin/sh`).

**Spec:** Rapport de revue complet du 2026-12-26 (session précédente), points Critical 1 à 4.

## Global Constraints

- TypeScript `strict`, pas de `any` non justifié, pas de `TODO`/`FIXME`.
- Aucun secret (mot de passe, URL de connexion) dans un log, une erreur, un e-mail ou un argument de commande.
- Toute modification est validée par `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm format:check`, `pnpm test`.
- Tests écrits avant le code (TDD) : chaque test doit échouer avant l'implémentation.
- Les migrations Prisma sont idempotentes (`IF NOT EXISTS`, `DO $$ ... $$`) et accompagnées d'une mise à jour de `schema.prisma`.
- Aucun changement de comportement en dehors du périmètre Critical ; les autres points de l'audit restent pour des lots ultérieurs.

## Review Focus

- Un échec `pg_dump`/`pg_restore` avec un mot de passe dans `DATABASE_URL` ne doit jamais produire de message/log/e-mail contenant ce mot de passe ni l'URL.
- Un échec transitoire de `prisma migrate deploy` ne doit jamais déclencher `db push`, une suppression dans `_prisma_migrations` ou un `migrate resolve` automatique ; l'entrypoint sort en erreur.
- Si la sauvegarde de sécurité pré-restauration échoue, la base cible ne doit jamais être écrasée (CLI, API, Server Action).
- Un import interrompu après insertion d'écoutes ou un changement de fuseau interrompu ne doit jamais laisser des agrégats considérés comme frais : les lectures retombent sur les écoutes brutes.
- Un rafraîchissement incrémental ne doit jamais marquer les agrégats frais si l'état antérieur est absent, `stale` ou dans un autre fuseau : il bascule en reconstruction complète.

---

### Task 1: Assainir les erreurs `pg_dump`/`pg_restore` et retirer `DATABASE_URL` des arguments

**Files:**
- Modify: `src/lib/backup.ts`
- Create: `test/backup.test.ts`

**Interfaces:**
- Produces (interne à `src/lib/backup.ts`):
  - `parseDatabaseUrl(raw: string): { env: NodeJS.ProcessEnv }` — convertit `postgresql://user:pass@host:5432/db?sslmode=...` en `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGSSLMODE` (si présent). Retire `schema` et les autres paramètres inconnus. Lève `Error("DATABASE_URL invalide ou manquant.")` sans inclure la valeur.
  - `runPg(program: "pg_dump" | "pg_restore", args: string[], env?: NodeJS.ProcessEnv): Promise<void>` — appelle `execFileAsync` avec `maxBuffer` borné ; en cas d'échec lève `Error(\`${program} a échoué (code ${code ?? "inconnu"})\`)` sans message d'origine, sans stderr et sans commande.
- Conserve: `backupDirectory`, `backupFilePath`, `listBackupFiles`, `createTemporarySnapshot`, `listBackups`, `runBackup`, `restoreDatabase`.
- `dumpDatabase(target)` appelle `pg_dump` sans `--dbname` et sans URL dans les args, puis `pg_restore --list <target>` (sans env de connexion nécessaire).
- `restoreDatabase(dumpFile)` appelle `pg_restore` sans `--dbname`, avec les mêmes options (`--clean --if-exists --no-owner --no-privileges --single-transaction`).

- [ ] **Step 1: Écrire les tests qui échouent dans `test/backup.test.ts`**

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { execFileMock } = vi.hoisted(() => ({ execFileMock: vi.fn() }));
vi.mock("node:child_process", () => ({ execFile: execFileMock }));

import { createTemporarySnapshot, restoreDatabase } from "@/lib/backup";

const SECRET_URL =
  "postgresql://statisfy:SUPERSECRET@db.internal:5432/statisfy?schema=public&sslmode=require";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DATABASE_URL = SECRET_URL;
});

describe("backup — assainissement des erreurs pg", () => {
  it("ne divulgue ni le mot de passe ni l'URL quand pg_dump échoue", async () => {
    execFileMock.mockImplementation(
      (_cmd: string, args: string[], _opts: unknown, cb: Function) => {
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
    expect(JSON.stringify(execFileMock.mock.calls)).not.toContain("SUPERSECRET");
  });

  it("passe la connexion par l'environnement et non par les arguments", async () => {
    execFileMock.mockImplementation(
      (_cmd: string, _args: string[], _opts: unknown, cb: Function) =>
        cb(null, "", ""),
    );
    await createTemporarySnapshot();
    const first = execFileMock.mock.calls[0];
    expect(first[0]).toBe("pg_dump");
    expect(JSON.stringify(first[1])).not.toContain("SUPERSECRET");
    expect((first[2] as { env: NodeJS.ProcessEnv }).env.PGPASSWORD).toBe("SUPERSECRET");
    expect((first[2] as { env: NodeJS.ProcessEnv }).env.PGSSLMODE).toBe("require");
  });

  it("masque l'URL dans les erreurs de pg_restore", async () => {
    execFileMock.mockImplementation(
      (_cmd: string, args: string[], _opts: unknown, cb: Function) =>
        cb(new Error(`Command failed: pg_restore ${args.join(" ")}`), "", "boom"),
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
```

- [ ] **Step 2: Lancer le test et vérifier l'échec**

Run: `pnpm test test/backup.test.ts`
Expected: FAIL (les messages contiennent `SUPERSECRET` / l'URL est dans les arguments).

- [ ] **Step 3: Implémenter dans `src/lib/backup.ts`**

1. Ajouter `parseDatabaseUrl`, `runPg`, et remplacer `execFileAsync(...)` dans `dumpDatabase` et `restoreDatabase` par `runPg`.
2. Pour `parseDatabaseUrl` : `new URL(raw)`, vérifier `protocol` `postgres:` ou `postgresql:`, `decodeURIComponent` du username/password, `hostname`, `port || "5432"`, `pathname.slice(1)` non vide. Renseigner l'env à partir de `process.env` puis les variables `PG*`. Map `searchParams.get("sslmode")` → `PGSSLMODE`.
3. `runPg` extrait `(error as { code?: unknown }).code` et lève une erreur générique. Ne jamais inclure `error.message`, `stderr` ni `args`.
4. Mettre à jour le commentaire de `dumpDatabase` (connexion par env, aucun secret en argv).

- [ ] **Step 4: Vérifier que le test passe**

Run: `pnpm test test/backup.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/backup.ts test/backup.test.ts
git commit -m "fix(backup): assainit les erreurs pg et sort DATABASE_URL des arguments"
```

---

### Task 2: Restauration bloquée si la sauvegarde de sécurité échoue

**Files:**
- Modify: `src/lib/backup.ts`, `src/app/api/restore/route.ts`, `src/lib/actions/backup.ts`, `scripts/restore-dump.ts`
- Modify: `test/backup.test.ts`

**Interfaces:**
- Produces: `export async function restoreWithSafetyBackup(dumpFile: string): Promise<BackupResult>` — exécute `runBackup()` ; si elle échoue, la promesse rejette et `restoreDatabase` n'est jamais appelée ; sinon lance `restoreDatabase(dumpFile)` et renvoie le résultat de la sauvegarde.
- `scripts/restore-dump.ts`, `POST /api/restore` et `restoreBackup` appellent tous `restoreWithSafetyBackup` et ne capturent plus silencieusement l'échec de `runBackup()`.
- Les commentaires « best-effort » sont remplacés par « bloquant : pas de restauration sans sauvegarde ».

- [ ] **Step 1: Ajouter les tests dans `test/backup.test.ts`**

```ts
import { restoreWithSafetyBackup } from "@/lib/backup";

describe("restoreWithSafetyBackup", () => {
  it("n'écrase pas la base si la sauvegarde préalable échoue", async () => {
    const dump = path.join(os.tmpdir(), `statisfy-restore-${Date.now()}.dump`);
    fs.writeFileSync(dump, "dump");
    execFileMock.mockImplementation(
      (cmd: string, args: string[], _opts: unknown, cb: Function) => {
        if (cmd === "pg_dump") {
          cb(new Error(`Command failed: pg_dump ${args.join(" ")}`), "", "boom");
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
      (cmd: string, _args: string[], _opts: unknown, cb: Function) =>
        cb(null, "", ""),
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
```

- [ ] **Step 2: Vérifier l'échec**

Run: `pnpm test test/backup.test.ts`
Expected: FAIL (`restoreWithSafetyBackup` n'existe pas).

- [ ] **Step 3: Implémenter**

1. Dans `src/lib/backup.ts`, ajouter `restoreWithSafetyBackup`.
2. `scripts/restore-dump.ts` : remplacer `const backup = await runBackup().catch(() => null);` par `const backup = await restoreWithSafetyBackup(file);` (le log affiche `backup.file` et `backup.directory` avant/après la restauration ; conserver les logs actuels en adaptant l'ordre : sauvegarde affichée puis « Restauration… » puis appel `restoreWithSafetyBackup` ; le plus simple est d'appeler `restoreWithSafetyBackup` et de logguer son résultat après).
3. `src/app/api/restore/route.ts` : remplacer les deux lignes `await runBackup().catch(...)` + `await restoreDatabase(file)` par `await restoreWithSafetyBackup(file)` ; adapter l'import.
4. `src/lib/actions/backup.ts` : idem, importer `restoreWithSafetyBackup` au lieu de `restoreDatabase, runBackup`.
5. Mettre à jour le commentaire de `POST /api/restore` et `restoreBackup` (sauvegarde bloquante).

- [ ] **Step 4: Vérifier tests + typecheck**

Run: `pnpm test test/backup.test.ts && pnpm exec tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/backup.ts src/app/api/restore/route.ts src/lib/actions/backup.ts scripts/restore-dump.ts test/backup.test.ts
git commit -m "fix(backup): bloque la restauration si la sauvegarde préalable échoue"
```

---

### Task 3: Entrypoint Docker fail-fast (suppression du fallback destructif)

**Files:**
- Modify: `docker-entrypoint.sh`
- Create: `test/docker-entrypoint.test.ts`

**Interfaces:**
- Le script lit `PRISMA_CLI_DIR="${PRISMA_CLI_DIR:-/app/prisma-cli}"` et l'utilise partout à la place de `/app/prisma-cli` (sous-shell `cd`, chemins `prisma/indexes.sql` et `prisma/backfill-daily-stats.sql`).
- Sur échec de `prisma migrate deploy` : message explicite sur stderr puis `exit 1`, sans `prisma db push`, sans `DELETE FROM _prisma_migrations`, sans `migrate resolve`.
- Sur dérive inattendue de `prisma migrate diff` : message explicite sur stderr puis `exit 1`, sans `db push` ni `migrate resolve`.
- La baseline legacy (base avec table `User` mais sans `_prisma_migrations`, lignes 23-40) est conservée telle quelle.
- La vérification des agrégats est complétée en Task 4 (l'entrypoint ne doit pas référencer `UserStatsState` avant la migration de Task 4).

- [ ] **Step 1: Écrire `test/docker-entrypoint.test.ts`**

```ts
import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(__dirname, "../docker-entrypoint.sh");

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
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("docker-entrypoint.sh", () => {
  it("échoue sans db push ni suppression de migrations quand migrate deploy échoue", () => {
    const { dir, log } = setupFakePrisma({ deployExit: 1, drift: false });
    dirs.push(dir);
    const result = spawnSync("sh", [SCRIPT], {
      env: {
        PATH: process.env.PATH,
        PRISMA_CLI_DIR: dir,
        PORT: "3000",
      },
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    const calls = fs.readFileSync(log, "utf8");
    expect(calls).toContain("migrate deploy");
    expect(calls).not.toContain("db push");
    expect(calls).not.toContain("migrate resolve");
  });

  it("échoue sur dérive de schéma sans db push", () => {
    const { dir, log } = setupFakePrisma({ deployExit: 0, drift: true });
    dirs.push(dir);
    const result = spawnSync("sh", [SCRIPT], {
      env: {
        PATH: process.env.PATH,
        PRISMA_CLI_DIR: dir,
        PORT: "3000",
      },
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    const calls = fs.readFileSync(log, "utf8");
    expect(calls).toContain("migrate diff");
    expect(calls).not.toContain("db push");
    expect(calls).not.toContain("migrate resolve");
  });
});
```

Note : dans le faux script `prisma`, remplacer la ligne `drift` par un `echo` valide (ex. `echo "[+] column extra"`) sans concaténation de quotes.

- [ ] **Step 2: Vérifier l'échec**

Run: `pnpm test test/docker-entrypoint.test.ts`
Expected: FAIL (le script actuel appelle `db push`/`migrate resolve` et sort 0 ou réconcilie).

- [ ] **Step 3: Modifier `docker-entrypoint.sh`**

1. En tête : `PRISMA_CLI_DIR="${PRISMA_CLI_DIR:-/app/prisma-cli}"`.
2. Remplacer `cd /app/prisma-cli` et `/app/prisma-cli/prisma/...` par `"$PRISMA_CLI_DIR"`.
3. Supprimer tout le bloc `if ! ./node_modules/.bin/prisma migrate deploy; then ... fi` et le remplacer par :

```sh
if ! ./node_modules/.bin/prisma migrate deploy; then
  echo "✖ Échec des migrations : intervention manuelle requise avant redémarrage." >&2
  exit 1
fi
```

4. Dans la vérification de dérive, remplacer le bloc `if [ -n "$unexpected" ]; then ... fi` par :

```sh
if [ -n "$unexpected" ]; then
  echo "✖ Schéma non aligné après migrations : intervention manuelle requise." >&2
  exit 1
fi
```

(conserver le `echo "⚠ Vérification du schéma impossible…; poursuite."` dans la branche `else`).
5. Ne laisser aucune occurrence de `db push`, `DELETE FROM _prisma_migrations` ou `migrate resolve --applied` hors du bloc baseline legacy.

- [ ] **Step 4: Vérifier**

Run: `pnpm test test/docker-entrypoint.test.ts && sh -n docker-entrypoint.sh`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add docker-entrypoint.sh test/docker-entrypoint.test.ts
git commit -m "fix(docker): échoue au lieu de réconcilier le schéma avec db push"
```

---

### Task 4: État des agrégats par utilisateur (fuseau + stale) et atomicité

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261226000000_stats_aggregate_state/migration.sql`
- Modify: `src/lib/stats/daily-store.ts`, `src/lib/sync/ingest.ts`, `src/lib/actions/connections.ts`, `src/lib/sync/recount.ts`, `src/lib/stats/timeline.ts`, `src/lib/stats/rankings.ts`, `src/lib/stats/insights.ts`, `prisma/backfill-daily-stats.sql`, `docker-entrypoint.sh`
- Modify: `test/daily-store.test.ts`
- Create: `test/ingest-state.test.ts`, `test/recount.test.ts`, `test/connections-timezone.test.ts`

**Interfaces:**
- Modèle Prisma :

```prisma
model UserStatsState {
  userId     String   @id
  timezone   String
  stale      Boolean  @default(false)
  computedAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

Ajouter `statsState UserStatsState?` dans `User`.
- Migration SQL idempotente : `CREATE TABLE IF NOT EXISTS "UserStatsState" (...)` + contrainte FK `UserStatsState_userId_fkey` `ON DELETE CASCADE ON UPDATE CASCADE` dans un bloc `DO $$` (même style que les migrations existantes).
- Nouvelles signatures dans `daily-store.ts` :

```ts
export async function beginUserStatsUpdate(userId: string): Promise<boolean>
export async function refreshUserStats(userId: string): Promise<void>
export async function refreshUserStatsForDays(userId: string, days: readonly string[]): Promise<void>
export async function refreshUserStatsForRange(userId: string, from: Date, to: Date): Promise<void>
export async function dropUserStats(userId: string): Promise<void>
export async function dropAllStats(): Promise<void>
export async function aggregatesAreFresh(userId: string, timeZone: string): Promise<boolean>
```

  - `beginUserStatsUpdate` : lit le fuseau utilisateur (via `userTimeZone`) ; retourne `false` si aucun utilisateur ; puis `updateMany({ where: { userId, timezone: timeZone, stale: false }, data: { stale: true } })` : si `count === 1` retourne `true` ; sinon force `updateMany({ where: { userId }, data: { stale: true } })` et retourne `false`.
  - `refreshUserStats` : dans le même `prisma.$transaction([...])` que les 3 `deleteMany` + 3 `INSERT`, ajoute un `prisma.userStatsState.upsert({ where: { userId }, create: { userId, timezone: timeZone, stale: false, computedAt: new Date() }, update: { timezone: timeZone, stale: false, computedAt: new Date() } })`.
  - `refreshUserStatsForDays` / `refreshUserStatsForRange` : si `userStatsState.findUnique({ where: { userId } })` est absent ou si `state.timezone !== timeZone`, appeler `refreshUserStats(userId)` et retourner ; sinon faire le refresh incrémental puis `prisma.userStatsState.update({ where: { userId }, data: { stale: false, computedAt: new Date() } })`.
  - `dropUserStats` / `dropAllStats` : ajouter `userStatsState.deleteMany` dans la même transaction.
  - `aggregatesAreFresh` : `const state = await prisma.userStatsState.findUnique({ where: { userId } }); return Boolean(state && state.timezone === timeZone && !state.stale);`.
  - Supprimer `getLastAggregateDay`, `getLatestCountedPlayDay` et le paramètre `kind`/`expectedDay` de `aggregatesAreFresh`.
- `ingest.ts` : dans la boucle d'insertion, au premier chunk contenant des `fresh` rows et **avant** `createMany`, appeler `canIncrement = await beginUserStatsUpdate(userId)` (initialiser `let canIncrement: boolean | null = null`). Après insertion, si `minPlayedAt && maxPlayedAt` : si `canIncrement === true` appeler `refreshUserStatsForRange(...)` ; sinon (ou en repli si l'incrémental échoue) appeler `refreshUserStats(userId)` ; si la reconstruction complète échoue encore, `dropUserStats` puis propager. Toujours `invalidateUserStats(userId)` à la fin. Supprimer l'import/usage de `getLastAggregateDay`.
- `connections.ts` `updateTimezone` : remplacer le `prisma.user.update` par `prisma.$transaction([prisma.user.update({ where: { id: user.id }, data: { timezone } }), prisma.userStatsState.updateMany({ where: { userId: user.id }, data: { stale: true } })])`, puis `refreshUserStats` comme aujourd'hui (en cas d'échec `dropUserStats` supprime aussi l'état).
- `recount.ts` : dans la transaction `[reset, evaluated]`, ajouter `prisma.userStatsState.deleteMany({})` comme troisième opération (l'état est reconstruit par `refreshAllUserStats()` ; en cas d'échec `dropAllStats` nettoie aussi).
- `prisma/backfill-daily-stats.sql` : après les DELETE/INSERT des 3 tables, ajouter dans la même transaction :
  `DELETE FROM "UserStatsState";` puis `INSERT INTO "UserStatsState" ("userId", "timezone", "stale", "computedAt") SELECT "id", "timezone", false, now() FROM "User";`.
- `docker-entrypoint.sh` condition de backfill : ajouter à la requête SQL `or (select count(*) from "UserStatsState") <> (select count(*) from "User")` et `or exists (select 1 from "User" u left join "UserStatsState" s on s."userId" = u."id" where s."userId" is null or s."stale" or s."timezone" <> u."timezone")`.
- `timeline.ts`, `rankings.ts`, `insights.ts` : appeler `aggregatesAreFresh(userId, timeZone)` sans `kind` ni `expectedDay` ; supprimer les variables `kind` devenues inutiles.

- [ ] **Step 1: Ajouter le schéma et la migration**

Modifier `prisma/schema.prisma` + créer la migration, puis lancer `pnpm db:generate` pour mettre à jour le client généré.

- [ ] **Step 2: Écrire les tests de `daily-store` (échec attendu)**

Adapter `test/daily-store.test.ts` :
- ajouter `userStatsState` au mock Prisma (`findUnique`, `updateMany`, `update`, `upsert`, `deleteMany`) ;
- par défaut `findUnique` renvoie `{ userId: "u1", timezone: "Europe/Paris", stale: false }`, `updateMany` renvoie `{ count: 1 }` ;
- `refreshUserStatsForRange` existants : le mock `findUnique` par défaut permet le chemin incrémental ; vérifier en plus que `userStatsState.update` est appelé avec `{ stale: false, computedAt: expect.any(Date) }` ;
- nouveaux tests :
  - `aggregatesAreFresh` renvoie `true` si état frais même fuseau ; `false` si état absent, `stale: true` ou fuseau différent ;
  - `refreshUserStats` inclut `userStatsState.upsert` (statut `stale: false`, fuseau utilisateur) dans la transaction ;
  - `refreshUserStatsForRange` avec état absent ou fuseau différent déclenche la reconstruction complète (deleteMany sans `day` + upsert) et non le refresh partiel ;
  - `beginUserStatsUpdate` retourne `true` si `updateMany` conditionnel a `count: 1`, sinon `false` et marque l'état existant `stale: true` ;
  - `dropUserStats` supprime aussi `userStatsState`.

Run: `pnpm test test/daily-store.test.ts`
Expected: FAIL (nouvelles fonctions/état absents).

- [ ] **Step 3: Implémenter `daily-store.ts`, les callers et les transitions**

Implémenter les signatures ci-dessus, mettre à jour `timeline.ts`, `rankings.ts`, `insights.ts`, `backfill-daily-stats.sql`, `docker-entrypoint.sh`.

- [ ] **Step 4: Écrire et implémenter les tests d'intégration des mutations**

Créer `test/ingest-state.test.ts` : mocker `@/lib/db`, `@/lib/settings`, `@/lib/stats/daily-store`, `@/lib/stats/cached`, appeler `ingestPlays("u1", [une écoute])` et vérifier :
- `beginUserStatsUpdate("u1")` est appelé **avant** `prisma.play.createMany` ;
- si `beginUserStatsUpdate` renvoie `true`, `refreshUserStatsForRange` est appelé ; s'il renvoie `false`, `refreshUserStats` est appelé ;
- si `createMany` échoue (erreur non P2002), la promesse rejette sans appel à `refreshUserStats` ni `invalidateUserStats` (l'état reste `stale`).

Créer `test/recount.test.ts` : mocker `@/lib/db`, `@/lib/stats/daily-store`, `@/lib/cache`, appeler `recountPlays(0.75)` et vérifier que la transaction inclut `prisma.userStatsState.deleteMany({})`, appelle `refreshAllUserStats()` et `clearCache()`, et qu'en cas d'échec de `refreshAllUserStats`, `dropAllStats()` est appelé puis l'erreur propagée.

Créer `test/connections-timezone.test.ts` : mocker `@/lib/db`, `@/lib/auth/dal`, `@/i18n/server`, `next/cache`, `@/lib/stats/daily-store`, `@/lib/stats/cached`, `@/lib/log` ; appeler `updateTimezone` avec un FormData `timezone=Europe/Paris` ; vérifier que `prisma.$transaction` contient `user.update` et `userStatsState.updateMany({ where: { userId }, data: { stale: true } })`, puis que `refreshUserStats` est appelé ; simuler un échec de `refreshUserStats` et vérifier que `dropUserStats` est appelé.

Implémenter `ingest.ts`, `connections.ts`, `recount.ts` en conséquence, puis lancer :

Run: `pnpm test test/daily-store.test.ts test/ingest-state.test.ts test/recount.test.ts test/connections-timezone.test.ts`
Expected: PASS.

- [ ] **Step 5: Validation complète**

Run: `pnpm lint && pnpm exec tsc --noEmit && pnpm format:check && pnpm test`
Expected: PASS (tous les tests, aucune erreur ni warning).

- [ ] **Step 6: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/20261226000000_stats_aggregate_state/migration.sql prisma/backfill-daily-stats.sql docker-entrypoint.sh src/lib/stats/daily-store.ts src/lib/sync/ingest.ts src/lib/actions/connections.ts src/lib/sync/recount.ts src/lib/stats/timeline.ts src/lib/stats/rankings.ts src/lib/stats/insights.ts test/daily-store.test.ts test/ingest-state.test.ts test/recount.test.ts test/connections-timezone.test.ts
git commit -m "fix(stats): trace la validité des agrégats par utilisateur et invalide avant mutation"
```

---

### Task 5: Vérification finale et PR

- [ ] **Step 1:** `pnpm lint && pnpm exec tsc --noEmit && pnpm format:check && pnpm test`
- [ ] **Step 2:** Vérifier `git status` propre et relire le diff complet (`git diff origin/v1.5...HEAD --stat`).
- [ ] **Step 3:** Créer une issue GitHub et une PR via l'outil `github` (branche `fix/critical-audit` → `v1.5` ou `main` selon la branche de référence de la PR #13 ; `v1.5`), description avec les 4 Critical, plan de test et résultats.
