# Lot Sécurité & accès (Important de l'audit 2026-12-26) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger les problèmes Important « Sécurité & accès » de l'audit : gardes admin par page, rate limiting fail-closed/borné et contournements IP, révocation OAuth Spotify, secret webhook chiffré et non exposé, durcissement SSRF des cibles admin, et pollution du catalogue partagé via imports.

**Architecture:** (1) `requireAdmin()` centralise le contrôle de rôle rejoué dans chaque page admin ; (2) le store de rate-limit refuse les nouvelles clés à capacité pleine, hache les clés longues, et `TRUST_PROXY_HEADERS` passe à `false` par défaut avec limites de repli ; (3) le callback OAuth revérifie `canConnectSpotify` et le statut `rejected` prime sur `hasConnection` ; (4) le secret webhook est chiffré (compatibilité lecture legacy) et n'est plus passé au client, les redirections sont refusées et les cibles link-local/métadonnées bloquées ; (5) les imports ne fournissent plus d'IDs externes ni de métadonnées globales (images/genres).

**Tech Stack:** Next.js 16 App Router, TypeScript strict, Prisma 7/PostgreSQL, Vitest 5, shell/docker compose.

**Spec:** Rapport de revue complet du 2026-12-26, section Sécurité & accès (Important).

## Global Constraints

- TypeScript `strict`, aucun `TODO`/`FIXME`, aucun secret dans les logs/HTML.
- TDD : chaque test échoue avant l'implémentation.
- Validation finale : `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm format:check`, `pnpm test`.
- On conserve les fonctionnalités auto-hébergées documentées (webhooks/SMTP/OpenObserve vers LAN/loopback d'admin) ; on bloque les redirections et les cibles link-local/métadonnées.
- Ne pas modifier les correctifs Critical déjà présents dans la branche de base.

## Review Focus

- Un compte non administrateur (ou rétrogradé) n'accède à aucune page `/admin/*` même sans passer par le layout.
- Un flood de clés distinctes ne désactive jamais le rate limiting pour une nouvelle clé, et une clé très longue ne fait pas croître la mémoire.
- Sans `TRUST_PROXY_HEADERS=true`, un `X-Forwarded-For` forgé n'a aucun effet et les routes publiques restent bornées.
- Une connexion Spotify recréée pendant un flux OAuth après révocation/refus est refusée.
- Le secret webhook n'est jamais présent dans le HTML/RSC client ; il est chiffré au repos ; un webhook ne suit pas de redirection ni une cible link-local/métadonnée.
- Un import utilisateur ne peut ni créer/réutiliser un ID Spotify externe ni écraser/poser images ou genres d'une entité globale.

---

### Task 1: Garde admin par page

**Files:**
- Modify: `src/lib/auth/dal.ts`, `src/app/(app)/admin/layout.tsx`, `src/app/(app)/admin/page.tsx`, `src/app/(app)/admin/users/page.tsx`, `src/app/(app)/admin/logs/page.tsx`, `src/app/(app)/admin/spotify/page.tsx`, `src/app/(app)/admin/invitations/page.tsx`, `src/app/(app)/admin/instance/page.tsx`
- Create: `test/auth-dal.test.ts`

**Interfaces:**
- Produces: `export async function requireAdmin(): Promise<CurrentUser>` dans `src/lib/auth/dal.ts` — appelle `getAdminUser()`, redirige vers `/dashboard` (`redirect` de `next/navigation`) si `null`, sinon renvoie l'utilisateur.
- Toutes les pages admin et le layout utilisent `requireAdmin()` au lieu de `getCurrentUser()` / `getAdminUser()` direct.

- [ ] **Step 1: Test `test/auth-dal.test.ts`**

Mocker `react` (`cache: (fn) => fn`), `next/navigation` (`redirect` qui lève `new Error("REDIRECT:/dashboard")`), `./session` (`readSession`), `@/lib/db` (`prisma.user.findUnique`). Tester :
- utilisateur admin → `requireAdmin()` renvoie l'utilisateur ;
- utilisateur non admin → rejette avec `REDIRECT:/dashboard`.

- [ ] **Step 2:** Lancer `pnpm test test/auth-dal.test.ts` → FAIL (`requireAdmin` absent).

- [ ] **Step 3:** Implémenter `requireAdmin` et remplacer les appels dans les 7 fichiers admin; supprimer les imports devenus inutiles.

- [ ] **Step 4:** `pnpm test test/auth-dal.test.ts && pnpm exec tsc --noEmit` → PASS.

- [ ] **Step 5:** Commit `fix(auth): protège chaque page admin avec requireAdmin`.

---

### Task 2: Rate limiting durci (fail-closed, clés bornées, proxy explicite, limites de repli)

**Files:**
- Modify: `src/lib/rate-limit-store.ts`, `src/lib/client-ip.ts`, `src/lib/auth/rate-limit.ts`, `src/lib/auth/actions.ts`, `src/app/api/wrapped/og/route.tsx`, `src/app/api/rum/route.ts`, `docker-compose.yml`, `docker-compose.prod.yml`, `.env.example`, `SECURITY.md`, `README.md`, `README.fr.md`
- Modify: `test/rate-limit.test.ts`, `test/client-ip.test.ts`

**Interfaces:**
- `rate-limit-store.ts` :
  - clés > 256 caractères hashées SHA-256 (`h:<hex>`) avant stockage ;
  - capacité `MAX_BUCKETS` atteinte ⇒ retourne `false` (fail-closed), sans évincer de seau actif ;
  - exporte `clearAllTokens(): void` pour les tests (ou `resetTokens` existant + capacité testable via timers ; ajouter `resetAllTokens`).
- `client-ip.ts` : `trustProxyHeaders()` renvoie `process.env.TRUST_PROXY_HEADERS === "true"` (défaut `false`).
- `auth/rate-limit.ts` : `clientIp()` renvoie `null` si `!trustProxyHeaders()`.
- `auth/actions.ts` : clés bornées (`email.slice(0,254)`) ; login ajoute un seau `login-email:<email>` (10 tentatives / 15 min) indépendant de l'IP, réinitialisé en cas de succès ; `login-user` existant borné.
- `wrapped/og` : limite toujours appliquée — `wrapped-og:<ip>` si IP connue, sinon `wrapped-og-token:<token>` si jeton, sinon `wrapped-og:local` ; 404 si jeton vide.
- `api/rum` : limite toujours appliquée — `rum-proxy:<ip>` si IP connue (240/min), sinon `rum-proxy:local` (2400/min).
- Compose : `statisfy` dev lié à `${STATISFY_BIND:-127.0.0.1}:3000:3000`, `TRUST_PROXY_HEADERS` par défaut `false` dans les deux compose ; `.env.example` documente `TRUST_PROXY_HEADERS="true"` seulement derrière proxy ; `SECURITY.md` décrit les limites de repli réelles (compte/email, jeton, seau local).

- [ ] **Step 1:** Mettre à jour `test/rate-limit.test.ts` (capacité pleine → `false`, clés longues bornées/distinctes) et `test/client-ip.test.ts` (défaut non fiable sans env ; trusted avec `true`). Lancer → FAIL.
- [ ] **Step 2:** Implémenter le store, `client-ip`, `rate-limit`, actions, routes et configs.
- [ ] **Step 3:** `pnpm test test/rate-limit.test.ts test/client-ip.test.ts` → PASS ; `pnpm exec tsc --noEmit`.
- [ ] **Step 4:** Commit `fix(security): rate limiting fail-closed et confiance proxy explicite`.

---

### Task 3: Révocation OAuth Spotify

**Files:**
- Modify: `src/lib/spotify-access-rules.ts`, `src/lib/sources/spotify-oauth.ts`, `test/spotify-access.test.ts`

**Interfaces:**
- `isSpotifyAccessGranted` : si `status === SPOTIFY_ACCESS_REJECTED` → `false` même avec `hasConnection: true` ; sinon comportement existant (compatibilité `hasConnection` pour `none`, `approved`/admin).
- `handleSpotifyCallback` : après validation session, avant `exchangeSpotifyCode`, appeler `await canConnectSpotify(sessionUser)` ; si `false`, logger un warning et retourner `back("?error=spotify_not_approved")`.

- [ ] **Step 1:** Ajouter au test existant le cas `rejected` + `hasConnection: true` → `false`; lancer → FAIL.
- [ ] **Step 2:** Implémenter règle + contrôle callback (import `canConnectSpotify`).
- [ ] **Step 3:** `pnpm test test/spotify-access.test.ts && pnpm exec tsc --noEmit` → PASS.
- [ ] **Step 4:** Commit `fix(spotify): bloque la reprise OAuth après révocation`.

---

### Task 4: Secret webhook chiffré/non exposé + durcissement SSRF admin

**Files:**
- Modify: `src/lib/webhook.ts`, `src/lib/actions/webhooks.ts`, `src/components/webhook-form.tsx`, `src/app/(app)/admin/instance/page.tsx`, `src/lib/net.ts`, `src/lib/actions/rum.ts`, `src/lib/email/transport.ts`
- Modify: `test/webhook.test.ts`, `test/net.test.ts`

**Interfaces:**
- `net.ts` :
  - `export function isLinkLocalOrMetadataIp(ip: string): boolean` — bloque IPv4 `169.254.0.0/16` (métadonnées/link-local), `0.0.0.0/8`, IPv6 `fe80::/10`, `::`, IPv4-mappées correspondantes ; ne bloque PAS RFC1918 ni loopback.
  - `export async function assertNotLinkLocalTarget(raw: string): Promise<URL>` — http(s) uniquement, résout l'hôte (`lookup all`) et rejette si une adresse est link-local/métadonnées/unspecified ; hostname non résolvable → rejette ; `localhost`/loopback autorisés (services LAN/auto-hébergés admin).
- `webhook.ts` :
  - `getWebhookConfig` déchiffre `secret` si préfixé `v1.` (`decryptJson<string>`), sinon compatibilité texte brut ; `saveWebhookConfig` stocke `encryptJson(secret)` si non vide, `""` sinon.
  - `sendWebhook` valide l'URL via `assertNotLinkLocalTarget`, utilise `redirect: "manual"` et traite toute réponse non-2xx (dont 3xx) comme échec.
- `actions/webhooks.ts` : secret vide conservé si URL renseignée ; si URL vide → efface URL+secret ; validation URL via `isWebhookUrl` + `assertNotLinkLocalTarget` (erreur `admin.webhookInvalidUrl`).
- `webhook-form.tsx` : props `{ url: string; hasSecret: boolean }`, champ secret `defaultValue=""` avec placeholder masqué si `hasSecret`.
- `admin/instance/page.tsx` : ne plus passer `webhook.secret`, passer `hasSecret={Boolean(webhook.secret)}`.
- `actions/rum.ts` `testRumConnection` : `await assertNotLinkLocalTarget(target.origin)` avant fetch (erreur `admin.rumInvalidUrl`).
- `email/transport.ts` : avant `verify()`/`sendMail()` (test et envoi) appeler `assertNotLinkLocalTarget("smtp://" + host)`? Non : ajouter `assertNotLinkLocalHost(host)` dans net.ts (résolution + rejet link-local/métadonnées) et l'utiliser dans `sendEmail`/`sendTestEmail`, en renvoyant l'erreur existante.

- [ ] **Step 1:** Tests rouges : `test/webhook.test.ts` — `saveWebhookConfig` chiffre (`v1.`), `getWebhookConfig` déchiffre et lit legacy, `sendWebhook` envoie `redirect: "manual"` et échoue sur 302 ; `test/net.test.ts` — `isLinkLocalOrMetadataIp` bloque `169.254.169.254`, `fe80::1`, autorise `192.168.1.10`, `127.0.0.1`.
- [ ] **Step 2:** Implémenter. `pnpm test test/webhook.test.ts test/net.test.ts && pnpm exec tsc --noEmit` → PASS.
- [ ] **Step 3:** Commit `fix(security): chiffre le secret webhook et durcit les cibles admin`.

---

### Task 5: Imports sans IDs externes ni métadonnées globales

**Files:**
- Modify: `src/lib/sources/importer.ts`, `src/lib/sources/your-spotify.ts`, `src/lib/sync/ingest.ts`, `test/importer.test.ts`, `test/your-spotify.test.ts`

**Interfaces:**
- `parseSpotifyHistory` : ne renseigne plus `externalTrackId` (même si `spotify_track_uri` est présent/forgé) ; conserve le comportement existant pour le reste.
- `mapYourSpotifyData` : ne renseigne plus `externalTrackId`, `externalArtistId`, `externalAlbumId`, `imageUrl`, `artistImageUrl`, `genres` sur les `RawPlay` (les métadonnées visuelles seront enrichies côté serveur).
- `ingest.ts` (défense en profondeur) : pour `play.origin === "import"`, ignorer les IDs externes (`external*Id`) et ne jamais appliquer `genres`/`artistImageUrl`/`imageUrl`/`isrc` à la création ou la mise à jour d'entités globales ; `durationMs` reste utilisé pour le comptage.
- Tests : mettre à jour `importer.test.ts` (URI forgé → `externalTrackId` undefined) et `your-spotify.test.ts` (IDs externes/images/genres absents ; le reste inchangé).

- [ ] **Step 1:** Modifier les tests pour attendre l'absence des champs non fiables ; lancer `pnpm test test/importer.test.ts test/your-spotify.test.ts` → FAIL.
- [ ] **Step 2:** Implémenter les 3 fichiers ; vérifier aussi `pnpm test test/ingest-state.test.ts`.
- [ ] **Step 3:** `pnpm test test/importer.test.ts test/your-spotify.test.ts test/ingest-state.test.ts && pnpm exec tsc --noEmit` → PASS.
- [ ] **Step 4:** Commit `fix(security): ignore les IDs et métadonnées externes des imports`.

---

### Task 6: Validation finale, revue et PR

- [ ] `pnpm lint && pnpm exec tsc --noEmit && pnpm format:check && pnpm test`
- [ ] Revue finale indépendante du diff de branche, correction des Critical/Important, ledger.
- [ ] Push de `fix/security-audit`, PR empilée sur `fix/critical-audit` (ou base décidée), issue liée.
