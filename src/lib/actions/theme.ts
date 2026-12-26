"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "../auth/dal";
import { prisma } from "../db";
import {
  normalizeThemeConfig,
  serializeThemeConfig,
  type ThemeConfig,
} from "../themes/config";
import { getI18n } from "@/i18n/server";
import { logEvent } from "../log";

export type ThemeSaveResult = {
  ok?: boolean;
  error?: string;
  config?: ThemeConfig;
};

/** Enregistre la configuration du thème automatique du compte. */
export async function saveThemeConfig(
  config: ThemeConfig,
): Promise<ThemeSaveResult> {
  const user = await getCurrentUser();
  const normalized = normalizeThemeConfig(config);
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { themeConfig: serializeThemeConfig(normalized) },
    });
  } catch (error) {
    const { t } = await getI18n();
    await logEvent({
      level: "warn",
      source: "system",
      message: "Échec d'enregistrement du thème",
      userId: user.id,
      meta: { error: error instanceof Error ? error.message : String(error) },
    }).catch(() => undefined);
    return { error: t("err.actionFailed") };
  }
  revalidatePath("/settings/studio");
  revalidatePath("/dashboard");
  return { ok: true, config: normalized };
}
