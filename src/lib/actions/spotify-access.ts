"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "../db";
import { getAdminUser, getCurrentUser } from "../auth/dal";
import {
  SPOTIFY_ACCESS_APPROVED,
  SPOTIFY_ACCESS_NONE,
  SPOTIFY_ACCESS_PENDING,
  SPOTIFY_ACCESS_REJECTED,
} from "../spotify-access";
import { clientIp, takeToken } from "../auth/rate-limit";
import { logEvent } from "../log";
import { getI18n } from "@/i18n/server";
import type { MutationOutcome } from "../optimistic";

export type SpotifyAccessState =
  { ok?: boolean; error?: string; message?: string } | undefined;

/** L'utilisateur demande l'accès à l'API Spotify, en précisant son compte. */
export async function requestSpotifyAccess(
  _state: SpotifyAccessState,
  formData: FormData,
): Promise<SpotifyAccessState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();

  // Anti-abus : limite les demandes répétées d'un même compte.
  const ip = await clientIp();
  if (!takeToken(`spotify-request:${user.id}:${ip}`, 20, 60 * 60 * 1000)) {
    return { error: t("autherr.rateLimited", { minutes: 60 }) };
  }

  const account = String(formData.get("account") ?? "")
    .trim()
    .slice(0, 200);
  if (!account) return { error: t("err.spotifyAccountRequired") };

  const current = await prisma.user.findUnique({
    where: { id: user.id },
    select: { spotifyAccessStatus: true },
  });
  // Un compte déjà approuvé (ou un administrateur) ne redescend pas en attente.
  const approved =
    user.isAdmin || current?.spotifyAccessStatus === SPOTIFY_ACCESS_APPROVED;

  const now = new Date();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      spotifyAccessStatus: approved
        ? SPOTIFY_ACCESS_APPROVED
        : SPOTIFY_ACCESS_PENDING,
      spotifyAccount: account,
      spotifyRequestedAt: now,
      ...(approved ? {} : { spotifyDecidedAt: null }),
    },
  });

  revalidatePath("/settings/sources");
  return { ok: true, message: t("msg.spotifyRequested") };
}

/** Un administrateur approuve une demande d'accès Spotify. */
export async function approveSpotifyAccess(
  formData: FormData,
): Promise<MutationOutcome> {
  const { t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };

  const userId = String(formData.get("userId") ?? "");
  // On n'agit pas sur son propre compte (cohérent avec les autres actions admin).
  if (!userId || userId === admin.id) return { error: t("err.forbidden") };

  // `updateMany` : ne lève pas d'erreur si l'identifiant n'existe pas.
  const updated = await prisma.user.updateMany({
    where: { id: userId },
    data: {
      spotifyAccessStatus: SPOTIFY_ACCESS_APPROVED,
      spotifyDecidedAt: new Date(),
    },
  });
  await logEvent({
    level: "info",
    source: "admin",
    message: "Accès Spotify approuvé",
    userId: admin.id,
    meta: { targetUserId: userId },
  });
  revalidatePath("/admin/spotify");
  if (updated.count === 0) return { error: t("err.userNotFound") };
  return { ok: true };
}

/** Un administrateur refuse une demande d'accès Spotify. */
export async function rejectSpotifyAccess(
  formData: FormData,
): Promise<MutationOutcome> {
  const { t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };

  const userId = String(formData.get("userId") ?? "");
  if (!userId || userId === admin.id) return { error: t("err.forbidden") };

  const updated = await prisma.user.updateMany({
    where: { id: userId },
    data: {
      spotifyAccessStatus: SPOTIFY_ACCESS_REJECTED,
      spotifyDecidedAt: new Date(),
    },
  });
  // Un refus doit aussi couper une éventuelle connexion créée avant la mise
  // en place de la validation : sinon `isSpotifyAccessGranted` continuerait
  // d'autoriser le compte via `hasConnection`.
  await prisma.sourceConnection.deleteMany({
    where: { userId, type: "spotify" },
  });
  await logEvent({
    level: "info",
    source: "admin",
    message: "Accès Spotify refusé",
    userId: admin.id,
    meta: { targetUserId: userId },
  });
  revalidatePath("/admin/spotify");
  if (updated.count === 0) return { error: t("err.userNotFound") };
  return { ok: true };
}

/**
 * Un administrateur révoque un accès Spotify déjà approuvé : la connexion
 * (et ses jetons) est supprimée et l'utilisateur devra refaire une demande.
 */
export async function revokeSpotifyAccess(
  formData: FormData,
): Promise<MutationOutcome> {
  const { t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };

  const userId = String(formData.get("userId") ?? "");
  if (!userId || userId === admin.id) return { error: t("err.forbidden") };

  const updated = await prisma.user.updateMany({
    where: { id: userId },
    data: {
      spotifyAccessStatus: SPOTIFY_ACCESS_NONE,
      spotifyDecidedAt: new Date(),
    },
  });
  await prisma.sourceConnection.deleteMany({
    where: { userId, type: "spotify" },
  });
  await logEvent({
    level: "warn",
    source: "admin",
    message: "Accès Spotify révoqué",
    userId: admin.id,
    meta: { targetUserId: userId },
  });
  revalidatePath("/admin/spotify");
  if (updated.count === 0) return { error: t("err.userNotFound") };
  return { ok: true };
}

/** L'utilisateur annule sa propre demande d'accès encore en attente. */
export async function cancelSpotifyRequest(): Promise<void> {
  const user = await getCurrentUser();
  await prisma.user.updateMany({
    where: { id: user.id, spotifyAccessStatus: SPOTIFY_ACCESS_PENDING },
    data: { spotifyAccessStatus: SPOTIFY_ACCESS_NONE, spotifyDecidedAt: null },
  });
  revalidatePath("/settings/sources");
}
