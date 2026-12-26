/**
 * Limiteur de débit en mémoire (fenêtre fixe, par clé).
 *
 * Isolé de tout contexte Next (pas de `server-only`, pas de `next/headers`)
 * afin de rester testable en environnement Node.
 *
 * Suffisant pour une instance auto-hébergée mono-processus : les compteurs
 * sont locaux et réinitialisés au redémarrage.
 */
import { createHash } from "node:crypto";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5_000;
const MAX_KEY_LENGTH = 256;

/** Borne la taille des clés stockées (les clés longues sont hachées). */
function normalizeKey(key: string): string {
  if (key.length <= MAX_KEY_LENGTH) return key;
  return `h:${createHash("sha256").update(key).digest("hex")}`;
}

/**
 * Retire les seaux expirés. On n'évince **jamais** un seau encore actif : sinon
 * un attaquant pourrait, en générant assez de clés distinctes, faire supprimer
 * le compteur qui le limite et contourner le throttle.
 */
function evictExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Consomme un jeton ; renvoie `false` si la limite est dépassée. */
export function takeToken(
  key: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const bucketKey = normalizeKey(key);
  const bucket = buckets.get(bucketKey);
  if (bucket && bucket.resetAt > now) {
    bucket.count += 1;
    return bucket.count <= limit;
  }
  evictExpired(now);
  if (buckets.size >= MAX_BUCKETS) {
    // Capacité atteinte : fail-closed. Accepter sans enregistrer permettrait
    // un contournement total du rate limiting sous flood de clés.
    return false;
  }
  buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
  return true;
}

/** Réinitialise le compteur d'une clé (ex. après une connexion réussie). */
export function resetTokens(key: string): void {
  buckets.delete(normalizeKey(key));
}

/** Vide tous les seaux (tests / arrêt propre). */
export function resetAllTokens(): void {
  buckets.clear();
}

/** Nombre total de seaux suivis (utile aux tests / au diagnostic). */
export function bucketCount(): number {
  return buckets.size;
}
