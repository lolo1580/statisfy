"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "../db";
import { getCurrentUser } from "../auth/dal";
import { randomToken } from "../crypto";
import { getI18n } from "@/i18n/server";
import {
  DEFAULT_PROFILE_SHARE_CONFIG,
  serializeProfileShareConfig,
} from "../profile-share";

/** Génère un jeton de partage unique (collision quasi impossible). */
async function generateShareToken(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = randomToken(24);
    const existing = await prisma.user.findFirst({
      where: { wrappedShareToken: token },
      select: { id: true },
    });
    if (!existing) return token;
  }
  throw new Error("Impossible de générer un jeton de partage.");
}

/** Active (ou régénère) le partage public du récapitulatif. */
export async function enableWrappedShare(): Promise<void> {
  const user = await getCurrentUser();
  const token = await generateShareToken();
  await prisma.user.update({
    where: { id: user.id },
    data: { wrappedShareToken: token },
  });
  revalidatePath("/settings/data");
}

/** Désactive le partage public du récapitulatif. */
export async function disableWrappedShare(): Promise<void> {
  const user = await getCurrentUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { wrappedShareToken: null },
  });
  revalidatePath("/settings/data");
}

/** Génère un jeton de profil unique (collision quasi impossible). */
async function generateProfileShareToken(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = randomToken(24);
    const existing = await prisma.user.findFirst({
      where: { profileShareToken: token },
      select: { id: true },
    });
    if (!existing) return token;
  }
  throw new Error("Impossible de générer un jeton de partage.");
}

/** Active (ou régénère) le partage public du profil. */
export async function enableProfileShare(): Promise<void> {
  const user = await getCurrentUser();
  const token = await generateProfileShareToken();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      profileShareToken: token,
      profileShareConfig: serializeProfileShareConfig(
        DEFAULT_PROFILE_SHARE_CONFIG,
      ),
    },
  });
  revalidatePath("/settings/data");
}

/** Désactive le partage public du profil. */
export async function disableProfileShare(): Promise<void> {
  const user = await getCurrentUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { profileShareToken: null, profileShareConfig: null },
  });
  revalidatePath("/settings/data");
}

/** Met à jour les sections exposées publiquement (cases à cocher). */
export async function updateProfileShareConfig(
  formData: FormData,
): Promise<{ ok?: boolean; error?: string; message?: string } | undefined> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const current = await prisma.user.findUnique({
    where: { id: user.id },
    select: { profileShareToken: true, profileShareConfig: true },
  });
  if (!current?.profileShareToken) {
    return { error: t("err.actionFailed") };
  }

  const config = {
    topArtists: formData.get("topArtists") === "on",
    topTracks: formData.get("topTracks") === "on",
    recentPlays: formData.get("recentPlays") === "on",
    heatmap: formData.get("heatmap") === "on",
  };
  // Toutes les sections peuvent être masquées : c'est un choix explicite de
  // l'utilisateur, pas une erreur de manipulation. Les totaux restent visibles
  // et l'utilisateur peut désactiver complètement le partage depuis la même
  // page s'il le souhaite.
  await prisma.user.update({
    where: { id: user.id },
    data: { profileShareConfig: serializeProfileShareConfig(config) },
  });
  revalidatePath("/settings/data");
  return { ok: true, message: t("settings.saved") };
}
