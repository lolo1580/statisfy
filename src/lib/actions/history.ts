"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "../auth/dal";
import { prisma } from "../db";
import {
  normalizeHistoryConfig,
  serializeHistoryConfig,
  type HistoryConfig,
  type HistoryPanelId,
  type HistoryVariant,
} from "../history";
import type { LayoutSaveResult } from "../panel-layout";
import { getI18n } from "@/i18n/server";
import { logEvent } from "../log";

export type HistorySaveResult = LayoutSaveResult<
  HistoryPanelId,
  HistoryVariant
>;

/** Enregistre la disposition personnelle de l'historique. */
export async function saveHistoryConfig(
  config: HistoryConfig,
): Promise<HistorySaveResult> {
  const user = await getCurrentUser();
  const normalized = normalizeHistoryConfig(config);
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { historyConfig: serializeHistoryConfig(normalized) },
    });
  } catch (error) {
    const { t } = await getI18n();
    await logEvent({
      level: "warn",
      source: "system",
      message: "Échec d'enregistrement de l'historique",
      userId: user.id,
      meta: { error: error instanceof Error ? error.message : String(error) },
    }).catch(() => undefined);
    return { error: t("err.actionFailed") };
  }
  revalidatePath("/history");
  return { ok: true, config: normalized };
}
