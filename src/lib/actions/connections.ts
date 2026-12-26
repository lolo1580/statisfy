"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "../db";
import { getAdminUser, getCurrentUser } from "../auth/dal";
import {
  runImport,
  runPlaysIngest,
  runSyncForConnection,
} from "../sync/engine";
import { enrichMissingDurations, enrichMissingImages } from "../sources/enrich";
import {
  buildYourSpotifyData,
  mapYourSpotifyData,
} from "../sources/your-spotify";
import {
  SETTING_ALLOW_REGISTRATION,
  SETTING_MIN_LISTEN_RATIO,
  getMinListenRatio,
  setSetting,
} from "../settings";
import { recountPlays } from "../sync/recount";
import { invalidateUserStats } from "../stats/cached";
import { dropUserStats, refreshUserStats } from "../stats/daily-store";
import { logEvent, errorMessage } from "../log";
import { getI18n } from "@/i18n/server";
import type { MutationOutcome } from "../optimistic";

export type SettingsState =
  | {
      ok?: boolean;
      error?: string;
      message?: string;
    }
  | undefined;

/**
 * Identifiant de suivi d'import fourni par le formulaire (UUID). Permet au
 * client d'interroger `/api/jobs/<id>` pendant que l'action s'exécute.
 */
function importJobId(formData: FormData): string | undefined {
  const raw = String(formData.get("runId") ?? "").trim();
  return /^[A-Za-z0-9-]{8,64}$/.test(raw) ? raw : undefined;
}

export async function deleteConnection(
  formData: FormData,
): Promise<MutationOutcome> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const id = String(formData.get("connectionId") ?? "");
  if (!id) return { error: t("err.connectionNotFound") };

  const deleted = await prisma.sourceConnection.deleteMany({
    where: { id, userId: user.id },
  });
  revalidatePath("/settings/sources");
  if (deleted.count === 0) return { error: t("err.connectionNotFound") };
  return { ok: true };
}

export async function syncConnection(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const id = String(formData.get("connectionId") ?? "");
  const connection = await prisma.sourceConnection.findFirst({
    where: { id, userId: user.id },
  });
  if (!connection) return { error: t("err.connectionNotFound") };

  try {
    const result = await runSyncForConnection(connection.id);
    revalidatePath("/settings/sources");
    revalidatePath("/dashboard");
    return { ok: true, message: t("msg.syncDone", { count: result.inserted }) };
  } catch (error) {
    console.error("[sync] échec de la synchronisation", error);
    revalidatePath("/settings/sources");
    return { error: t("err.syncFailed") };
  }
}

export async function importHistory(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const files = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (files.length === 0) {
    return { error: t("err.selectFile") };
  }

  const payload: Array<{ name: string; data: Uint8Array }> = [];
  for (const file of files) {
    payload.push({
      name: file.name,
      data: new Uint8Array(await file.arrayBuffer()),
    });
  }

  try {
    const result = await runImport(user.id, payload, {
      jobId: importJobId(formData),
    });
    if (result.total === 0) return { error: t("err.noHistory") };

    // Complète les pochettes manquantes (les imports n'en contiennent pas).
    let enriched = 0;
    try {
      const enrichment = await enrichMissingImages(user.id, { max: 40 });
      enriched = enrichment.artistsUpdated + enrichment.albumsUpdated;
    } catch {
      // L'enrichissement est optionnel : l'import reste valide sans lui.
    }

    // Complète les durées manquantes puis applique le seuil de comptabilisation.
    try {
      await enrichMissingDurations(user.id, { max: 60 });
      await recountPlays(await getMinListenRatio());
    } catch {
      // Optionnel : l'import reste valide même si l'enrichissement échoue.
    }

    revalidatePath("/settings/import");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message:
        t("msg.importDone", {
          inserted: result.inserted,
          total: result.total,
          files: result.files,
        }) + (enriched ? t("msg.importDoneVisuals", { count: enriched }) : ""),
    };
  } catch (error) {
    console.error("[import] échec de l'import", error);
    return { error: t("err.importFailed") };
  }
}

/** Importe un dump MongoDB de *Your Spotify* (BSON/JSON, éventuellement zippé). */
export async function importYourSpotify(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const files = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length === 0) return { error: t("err.selectFile") };

  try {
    const payload: Array<{ name: string; data: Uint8Array }> = [];
    for (const file of files) {
      payload.push({
        name: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
      });
    }

    const { data, counts } = buildYourSpotifyData(payload);
    if ((counts.infos ?? 0) === 0) return { error: t("ys.err.noInfos") };

    const { plays } = mapYourSpotifyData(data);
    const result = await runPlaysIngest(user.id, plays, {
      jobId: importJobId(formData),
    });

    revalidatePath("/settings/import");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: t("msg.yourspotifyDone", {
        inserted: result.inserted,
        total: result.total,
      }),
    };
  } catch (error) {
    console.error("[import] échec de l'import", error);
    return { error: t("err.importFailed") };
  }
}

/** Complète les pochettes / photos d'artistes manquantes via le catalogue Spotify. */
export async function enrichImages(
  _state: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  try {
    const result = await enrichMissingImages(user.id, { max: 80 });
    revalidatePath("/settings/sources");
    revalidatePath("/dashboard");
    revalidatePath("/history");
    return {
      ok: true,
      message: t("msg.enrichDone", {
        albums: result.albumsUpdated,
        albumsChecked: result.albumsChecked,
        artists: result.artistsUpdated,
        artistsChecked: result.artistsChecked,
      }),
    };
  } catch (error) {
    console.error("[enrich] échec de l'enrichissement", error);
    await logEvent({
      level: "error",
      source: "source",
      message: "Échec de l'enrichissement des visuels",
      userId: user.id,
      meta: { error: errorMessage(error) },
    });
    return { error: t("err.enrichFailed") };
  }
}

export async function updateEmailNotifications(
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const enabled = formData.get("emailNotifications") === "on";
  await prisma.user.update({
    where: { id: user.id },
    data: { emailNotifications: enabled },
  });
  revalidatePath("/settings");
  return { ok: true, message: t("settings.saved") };
}

export async function updateName(formData: FormData): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 80);
  if (name.length < 2) return { error: t("validation.nameMin") };
  await prisma.user.update({ where: { id: user.id }, data: { name } });
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: true, message: t("settings.saved") };
}

export async function updateTimezone(
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  const timezone = String(formData.get("timezone") ?? "").trim();
  if (!timezone) return { error: t("err.invalidTimezone") };
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    return { error: t("err.invalidTimezone") };
  }
  // Le changement de fuseau et l'invalidation des agrégats sont atomiques :
  // un crash avant la reconstruction laisse l'état `stale` (repli sur `Play`).
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { timezone } }),
    prisma.userStatsState.updateMany({
      where: { userId: user.id },
      data: { stale: true },
    }),
  ]);
  // Les jours locaux changent : on reconstruit les agrégats quotidiens. En cas
  // d'échec, on les supprime pour que les lectures utilisent les écoutes brutes.
  try {
    await refreshUserStats(user.id);
  } catch (error) {
    await dropUserStats(user.id).catch(() => undefined);
    invalidateUserStats(user.id);
    await logEvent({
      level: "error",
      source: "admin",
      message: "Échec de la reconstruction après changement de fuseau",
      userId: user.id,
      meta: { error: errorMessage(error) },
    });
    return { error: t("err.actionFailed") };
  }
  invalidateUserStats(user.id);
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: true, message: t("settings.saved") };
}

export async function setRegistration(
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };
  const enabled = String(formData.get("enabled") ?? "") === "true";
  await setSetting(SETTING_ALLOW_REGISTRATION, enabled ? "true" : "false");
  await logEvent({
    level: "info",
    source: "admin",
    message: enabled ? "Inscriptions activées" : "Inscriptions désactivées",
    userId: admin.id,
  });
  revalidatePath("/admin/instance");
  return { ok: true, message: t("settings.saved") };
}

/**
 * Règle le seuil de comptabilisation d'une écoute (en pourcentage) et
 * recalcule l'indicateur `counted` de toutes les écoutes.
 */
export async function setMinListenRatio(
  formData: FormData,
): Promise<SettingsState> {
  const { t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };
  const percent = Number(formData.get("percent"));
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    return { error: t("err.invalidThreshold") };
  }
  const ratio = percent / 100;
  await setSetting(SETTING_MIN_LISTEN_RATIO, String(ratio));
  try {
    await recountPlays(ratio);
  } catch (error) {
    await logEvent({
      level: "error",
      source: "admin",
      message: "Échec du recalcul après changement de seuil",
      userId: admin.id,
      meta: { ratio, error: errorMessage(error) },
    });
    return { error: t("err.recountFailed") };
  }
  await logEvent({
    level: "info",
    source: "admin",
    message: "Seuil d'écoute modifié",
    userId: admin.id,
    meta: { ratio },
  });
  revalidatePath("/admin/instance");
  revalidatePath("/dashboard");
  return { ok: true, message: t("admin.thresholdSaved") };
}
