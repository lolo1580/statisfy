import "server-only";

import { prisma } from "../db";
import { isPlayCounted } from "../play-counting";
import { getMinListenRatio } from "../settings";
import { invalidateUserStats } from "../stats/cached";
import {
  beginUserStatsUpdate,
  dropUserStats,
  refreshUserStats,
  refreshUserStatsForRange,
} from "../stats/daily-store";
import type { RawPlay } from "../sources/types";
import { withLock } from "../lock";
import { buildDedupKey } from "./dedup";

/** Piste résolue : identifiant + durée (pour la règle des 3/4). */
type TrackRef = { id: string; durationMs: number | null };

export type IngestResult = {
  total: number;
  inserted: number;
  skipped: number;
};

/** Avancement d'un import (pour la barre de progression côté UI). */
export type IngestProgress = {
  processed: number;
  total: number;
  inserted: number;
};

export type IngestProgressHandler = (
  progress: IngestProgress,
) => void | Promise<void>;

const CHUNK_SIZE = 400;
/** Fréquence des notifications d'avancement (en écoutes traitées). */
const PROGRESS_EVERY = 500;

function mergeGenres(
  existing: string | null,
  incoming?: string[],
): string | null {
  if (!incoming?.length) return existing;
  let current: string[] = [];
  if (existing) {
    try {
      const parsed = JSON.parse(existing);
      if (Array.isArray(parsed))
        current = parsed.filter((g): g is string => typeof g === "string");
    } catch {
      current = [];
    }
  }
  const merged = [...new Set([...current, ...incoming])];
  return JSON.stringify(merged);
}

/** Violation de contrainte unique Prisma (P2002). */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Insère un lot d'écoutes en résolvant les entités artiste/album/piste.
 * Idempotent : les écoutes déjà présentes (même clé de déduplication) sont
 * ignorées.
 */
export async function ingestPlays(
  userId: string,
  plays: RawPlay[],
  onProgress?: IngestProgressHandler,
): Promise<IngestResult> {
  if (plays.length === 0) return { total: 0, inserted: 0, skipped: 0 };
  return withLock(`stats:${userId}`, () =>
    ingestPlaysLocked(userId, plays, onProgress),
  );
}

async function ingestPlaysLocked(
  userId: string,
  plays: RawPlay[],
  onProgress?: IngestProgressHandler,
): Promise<IngestResult> {
  const ratio = await getMinListenRatio();

  const artistByName = new Map<string, string>();
  const artistByExt = new Map<string, string>();
  const albumByKey = new Map<string, string>();
  const albumByExt = new Map<string, string>();
  const trackByKey = new Map<string, TrackRef>();
  const trackByExt = new Map<string, TrackRef>();

  async function resolveArtist(play: RawPlay): Promise<string> {
    const isImport = play.origin === "import";
    const ext = isImport ? undefined : play.externalArtistId;
    if (ext) {
      const cached = artistByExt.get(ext);
      if (cached) return cached;
      const ref = await prisma.externalRef.findUnique({
        where: {
          provider_externalId: { provider: play.provider, externalId: ext },
        },
        select: { artistId: true },
      });
      if (ref?.artistId) {
        artistByExt.set(ext, ref.artistId);
        return ref.artistId;
      }
    }

    const name = play.artistName;
    const cached = artistByName.get(name);
    if (cached) {
      if (ext) artistByExt.set(ext, cached);
      return cached;
    }

    let record = await prisma.artist.findUnique({ where: { name } });
    if (!record) {
      try {
        record = await prisma.artist.create({
          data: {
            name,
            imageUrl: isImport ? null : (play.artistImageUrl ?? null),
            genres:
              !isImport && play.genres?.length
                ? JSON.stringify([...new Set(play.genres)])
                : null,
          },
        });
      } catch (error) {
        // Course avec une autre synchro/import sur le même artiste : on relit
        // l'entité créée par l'autre transaction au lieu d'avorter le lot.
        if (!isUniqueViolation(error)) throw error;
        record = await prisma.artist.findUnique({ where: { name } });
        if (!record) throw error;
      }
    } else if (
      !isImport &&
      (play.genres?.length || (play.artistImageUrl && !record.imageUrl))
    ) {
      record = await prisma.artist.update({
        where: { id: record.id },
        data: {
          genres: mergeGenres(record.genres, play.genres) ?? record.genres,
          imageUrl: record.imageUrl ?? play.artistImageUrl ?? null,
        },
      });
    }

    artistByName.set(name, record.id);
    if (ext) {
      await prisma.externalRef.upsert({
        where: {
          provider_externalId: { provider: play.provider, externalId: ext },
        },
        create: {
          provider: play.provider,
          externalId: ext,
          artistId: record.id,
        },
        update: { artistId: record.id },
      });
      artistByExt.set(ext, record.id);
    }
    return record.id;
  }

  async function resolveAlbum(
    play: RawPlay,
    artistId: string,
  ): Promise<string | null> {
    if (!play.albumName) return null;
    const isImport = play.origin === "import";
    const ext = isImport ? undefined : play.externalAlbumId;
    if (ext) {
      const cached = albumByExt.get(ext);
      if (cached) return cached;
      const ref = await prisma.externalRef.findUnique({
        where: {
          provider_externalId: { provider: play.provider, externalId: ext },
        },
        select: { albumId: true },
      });
      if (ref?.albumId) {
        albumByExt.set(ext, ref.albumId);
        return ref.albumId;
      }
    }

    const key = `${artistId}|${play.albumName}`;
    const cached = albumByKey.get(key);
    if (cached) {
      if (ext) albumByExt.set(ext, cached);
      return cached;
    }

    let record = await prisma.album.findUnique({
      where: { artistId_name: { artistId, name: play.albumName } },
      select: { id: true, imageUrl: true },
    });
    if (!record) {
      try {
        record = await prisma.album.create({
          data: {
            artistId,
            name: play.albumName,
            imageUrl: isImport ? null : (play.imageUrl ?? null),
          },
          select: { id: true, imageUrl: true },
        });
      } catch (error) {
        // Course sur l'unicité (artistId, name) : on relit l'album existant.
        if (!isUniqueViolation(error)) throw error;
        record = await prisma.album.findUnique({
          where: { artistId_name: { artistId, name: play.albumName } },
          select: { id: true, imageUrl: true },
        });
        if (!record) throw error;
      }
    }
    albumByKey.set(key, record.id);
    if (ext) {
      await prisma.externalRef.upsert({
        where: {
          provider_externalId: { provider: play.provider, externalId: ext },
        },
        create: {
          provider: play.provider,
          externalId: ext,
          albumId: record.id,
        },
        update: { albumId: record.id },
      });
      albumByExt.set(ext, record.id);
    }
    return record.id;
  }

  async function resolveTrack(
    play: RawPlay,
    artistId: string,
    albumId: string | null,
  ): Promise<TrackRef> {
    const isImport = play.origin === "import";
    const ext = isImport ? undefined : play.externalTrackId;
    if (ext) {
      const cached = trackByExt.get(ext);
      if (cached) return cached;
      const ref = await prisma.externalRef.findUnique({
        where: {
          provider_externalId: { provider: play.provider, externalId: ext },
        },
        select: { trackId: true },
      });
      if (ref?.trackId) {
        const existing = await prisma.track.findUnique({
          where: { id: ref.trackId },
          select: { durationMs: true },
        });
        const value: TrackRef = {
          id: ref.trackId,
          durationMs: existing?.durationMs ?? null,
        };
        trackByExt.set(ext, value);
        return value;
      }
    }

    const key = `${artistId}|${albumId ?? ""}|${play.trackName}`;
    const cached = trackByKey.get(key);
    if (cached) {
      if (ext) trackByExt.set(ext, cached);
      return cached;
    }

    let record = await prisma.track.findFirst({
      where: { artistId, name: play.trackName, albumId: albumId ?? null },
      select: { id: true, durationMs: true },
    });
    if (!record) {
      record = await prisma.track.create({
        data: {
          artistId,
          albumId,
          name: play.trackName,
          durationMs: play.durationMs ?? null,
          imageUrl: isImport ? null : (play.imageUrl ?? null),
          isrc: isImport ? null : (play.isrc ?? null),
        },
        select: { id: true, durationMs: true },
      });
    }
    const value: TrackRef = { id: record.id, durationMs: record.durationMs };
    trackByKey.set(key, value);
    if (ext) {
      await prisma.externalRef.upsert({
        where: {
          provider_externalId: { provider: play.provider, externalId: ext },
        },
        create: {
          provider: play.provider,
          externalId: ext,
          trackId: record.id,
        },
        update: { trackId: record.id },
      });
      trackByExt.set(ext, value);
    }
    return value;
  }

  const seen = new Set<string>();

  // Préchargement des entités existantes (ids externes, albums, pistes) pour
  // éviter une requête par entité distincte (N+1). Les artistes ne sont
  // volontairement pas préchargés : leur résolution peut enrichir genres/image.
  const distinct = (values: Array<string | undefined>): string[] => [
    ...new Set(values.filter((v): v is string => Boolean(v))),
  ];
  const extIds = distinct(
    plays
      .filter((p) => p.origin !== "import")
      .flatMap((p) => [
        p.externalArtistId,
        p.externalAlbumId,
        p.externalTrackId,
      ]),
  );
  const albumNames = distinct(plays.map((p) => p.albumName?.trim()));
  const trackNames = distinct(plays.map((p) => p.trackName?.trim()));

  if (extIds.length > 0) {
    const refs = await prisma.externalRef.findMany({
      where: { externalId: { in: extIds } },
      select: {
        externalId: true,
        artistId: true,
        albumId: true,
        trackId: true,
      },
    });
    const refTrackIds = distinct(refs.map((r) => r.trackId ?? undefined));
    const refTracks =
      refTrackIds.length > 0
        ? await prisma.track.findMany({
            where: { id: { in: refTrackIds } },
            select: { id: true, durationMs: true },
          })
        : [];
    const durationByTrackId = new Map(
      refTracks.map((t) => [t.id, t.durationMs]),
    );
    for (const ref of refs) {
      if (ref.artistId) artistByExt.set(ref.externalId, ref.artistId);
      if (ref.albumId) albumByExt.set(ref.externalId, ref.albumId);
      if (ref.trackId) {
        trackByExt.set(ref.externalId, {
          id: ref.trackId,
          durationMs: durationByTrackId.get(ref.trackId) ?? null,
        });
      }
    }
  }
  if (albumNames.length > 0) {
    const albums = await prisma.album.findMany({
      where: { name: { in: albumNames } },
      select: { id: true, artistId: true, name: true },
    });
    for (const album of albums)
      albumByKey.set(`${album.artistId}|${album.name}`, album.id);
  }
  if (trackNames.length > 0) {
    const tracks = await prisma.track.findMany({
      where: { name: { in: trackNames } },
      select: {
        id: true,
        artistId: true,
        albumId: true,
        name: true,
        durationMs: true,
      },
    });
    for (const track of tracks) {
      trackByKey.set(`${track.artistId}|${track.albumId ?? ""}|${track.name}`, {
        id: track.id,
        durationMs: track.durationMs,
      });
    }
  }

  const rows: Array<{
    userId: string;
    trackId: string;
    artistId: string;
    albumId: string | null;
    playedAt: Date;
    msPlayed: number;
    counted: boolean;
    source: string;
    context: string | null;
    platform: string | null;
    country: string | null;
    skipped: boolean | null;
    shuffle: boolean | null;
    offline: boolean | null;
    incognito: boolean | null;
    reasonStart: string | null;
    reasonEnd: string | null;
    dedupKey: string;
  }> = [];

  let inserted = 0;
  for (let index = 0; index < plays.length; index += 1) {
    if (onProgress && index > 0 && index % PROGRESS_EVERY === 0) {
      await onProgress({ processed: index, total: plays.length, inserted });
    }
    const raw = plays[index];
    const trackName = raw.trackName?.trim();
    const artistName = raw.artistName?.trim();
    if (!trackName || !artistName) continue;
    // Normalise une fois pour toutes : la clé de dédup et la résolution des
    // entités utilisent alors exactement les mêmes valeurs (évite de créer des
    // artistes/pistes « fantômes » à cause d'espaces parasites).
    const play: RawPlay = {
      ...raw,
      artistName,
      trackName,
      albumName: raw.albumName?.trim() || undefined,
    };
    const dedupKey = buildDedupKey(play);
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const artistId = await resolveArtist(play);
    const albumId = await resolveAlbum(play, artistId);
    const track = await resolveTrack(play, artistId, albumId);

    const msPlayed = Math.max(
      0,
      Math.round(play.msPlayed ?? play.durationMs ?? 0),
    );
    const durationMs = play.durationMs ?? track.durationMs ?? null;

    rows.push({
      userId,
      trackId: track.id,
      artistId,
      albumId,
      playedAt: play.playedAt,
      msPlayed,
      counted: isPlayCounted(msPlayed, durationMs, ratio),
      source: play.origin ?? play.provider,
      context: play.context ?? null,
      platform: play.platform ?? null,
      country: play.country ?? null,
      skipped: play.skipped ?? null,
      shuffle: play.shuffle ?? null,
      offline: play.offline ?? null,
      incognito: play.incognito ?? null,
      reasonStart: play.reasonStart ?? null,
      reasonEnd: play.reasonEnd ?? null,
      dedupKey,
    });
  }

  if (onProgress) {
    await onProgress({
      processed: plays.length,
      total: plays.length,
      inserted,
    });
  }

  try {
    let minPlayedAt: Date | null = null;
    let maxPlayedAt: Date | null = null;
    let canIncrement: string | null | undefined = undefined;

    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE);
      const keys = chunk.map((r) => r.dedupKey);
      const existing = await prisma.play.findMany({
        where: { userId, dedupKey: { in: keys } },
        select: { dedupKey: true },
      });
      const existingKeys = new Set(existing.map((e) => e.dedupKey));
      const fresh = chunk.filter((r) => !existingKeys.has(r.dedupKey));
      if (fresh.length === 0) continue;

      // Plage d'écoutes réellement nouvelles : sert à ne recalculer que les
      // jours locaux concernés dans les agrégats matérialisés.
      for (const row of fresh) {
        if (!minPlayedAt || row.playedAt < minPlayedAt)
          minPlayedAt = row.playedAt;
        if (!maxPlayedAt || row.playedAt > maxPlayedAt)
          maxPlayedAt = row.playedAt;
      }

      // Marque les agrégats `stale` avant d'insérer : si le processus s'arrête
      // avant le rafraîchissement, les lectures retomberont sur `Play`.
      if (canIncrement === undefined) {
        canIncrement = await beginUserStatsUpdate(userId);
      }

      try {
        const result = await prisma.play.createMany({ data: fresh });
        inserted += result.count;
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Course avec une autre synchro/import : on insère ligne par ligne en
        // ignorant les doublons déjà créés (idempotent) plutôt que d'avorter.
        for (const row of fresh) {
          try {
            await prisma.play.create({ data: row });
            inserted += 1;
          } catch (rowError) {
            if (!isUniqueViolation(rowError)) throw rowError;
          }
        }
      }
    }

    if (onProgress) {
      await onProgress({
        processed: plays.length,
        total: plays.length,
        inserted,
      });
    }

    // Agrégats matérialisés : recalcule uniquement les jours couverts par les
    // nouvelles écoutes (une sync courante ne touche généralement qu'un jour).
    // Le cache est invalidé dans tous les cas : les genres d'artistes peuvent
    // avoir été rafraîchis pendant la résolution.
    if (minPlayedAt && maxPlayedAt) {
      try {
        // Incrémental uniquement si l'état était frais avant la mutation et si
        // le fuseau n'a pas changé ; sinon reconstruction complète.
        if (canIncrement) {
          await refreshUserStatsForRange(
            userId,
            minPlayedAt,
            new Date(maxPlayedAt.getTime() + 1),
            canIncrement,
          );
        } else {
          await refreshUserStats(userId);
        }
      } catch (error) {
        // Les écoutes sont déjà insérées : un échec du rafraîchissement ne doit
        // pas laisser des agrégats partiels. On tente une reconstruction
        // complète de l'utilisateur avant de propager l'erreur.
        console.error(
          "[ingest] rafraîchissement échoué, reconstruction complète",
          error,
        );
        try {
          await refreshUserStats(userId);
        } catch (fullError) {
          // Dernier recours : on supprime les agrégats de l'utilisateur pour que
          // les lectures retombent sur les écoutes brutes plutôt que d'afficher
          // des chiffres périmés.
          await dropUserStats(userId).catch(() => undefined);
          throw fullError;
        }
      }
    }
  } finally {
    // Invalide le cache même en cas d'échec après insertion partielle.
    invalidateUserStats(userId);
  }

  return { total: rows.length, inserted, skipped: rows.length - inserted };
}
