"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "../auth/dal";
import { prisma } from "../db";
import {
  normalizeDashboardConfig,
  serializeDashboardConfig,
  type DashboardConfig,
  type DashboardPanelId,
  type TimelineVariant,
} from "../dashboard";
import type { LayoutSaveResult } from "../panel-layout";
import { getI18n } from "@/i18n/server";
import { logEvent } from "../log";

export type DashboardSaveResult = LayoutSaveResult<
  DashboardPanelId,
  TimelineVariant
>;

/** Enregistre la disposition personnelle du tableau de bord. */
export async function saveDashboardConfig(
  config: DashboardConfig,
): Promise<DashboardSaveResult> {
  const user = await getCurrentUser();
  const normalized = normalizeDashboardConfig(config);
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { dashboardConfig: serializeDashboardConfig(normalized) },
    });
  } catch (error) {
    const { t } = await getI18n();
    await logEvent({
      level: "warn",
      source: "system",
      message: "Échec d'enregistrement du tableau de bord",
      userId: user.id,
      meta: { error: error instanceof Error ? error.message : String(error) },
    }).catch(() => undefined);
    return { error: t("err.actionFailed") };
  }
  revalidatePath("/dashboard");
  return { ok: true, config: normalized };
}
