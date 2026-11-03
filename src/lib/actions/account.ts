"use server";

import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { getOptionalUser } from "../auth/dal";
import { deleteSession } from "../auth/session";
import { takeToken } from "../auth/rate-limit";
import { prisma } from "../db";
import { logEvent } from "../log";
import { verifyPassword } from "../password";

export type DeleteAccountState = { error?: string } | undefined;

/**
 * Suppression autonome du compte (RGPD) : exige le mot de passe courant et une
 * confirmation explicite. Toutes les données liées (écoutes, sources, sessions,
 * partages) sont supprimées en cascade.
 *
 * Un administrateur ne peut pas supprimer le **dernier** compte admin : sinon
 * l'instance n'aurait plus personne pour l'administrer.
 */
export async function deleteOwnAccount(
  _state: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  const { t } = await getI18n();
  const user = await getOptionalUser();
  if (!user) return { error: t("err.forbidden") };

  if (String(formData.get("confirm") ?? "") !== "on") {
    return { error: t("err.deleteConfirm") };
  }
  const password = String(formData.get("password") ?? "");
  if (!password) return { error: t("err.passwordRequired") };

  // Throttle : évite de tester des mots de passe en boucle depuis une session
  // volée.
  if (!takeToken(`delete-account:${user.id}`, 5, 60 * 60 * 1000)) {
    return { error: t("err.tooManyAttempts") };
  }

  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true, isAdmin: true },
  });
  if (!row) return { error: t("err.forbidden") };
  if (!(await verifyPassword(password, row.passwordHash))) {
    return { error: t("err.wrongPassword") };
  }

  let outcome: "deleted" | "lastAdmin" | "missing";
  try {
    // Isolation SERIALIZABLE : deux derniers administrateurs ne peuvent pas
    // supprimer leur compte en même temps et laisser l'instance sans admin.
    outcome = await prisma.$transaction(
      async (tx) => {
        const current = await tx.user.findUnique({
          where: { id: user.id },
          select: { isAdmin: true },
        });
        if (!current) return "missing";
        if (current.isAdmin) {
          const admins = await tx.user.count({ where: { isAdmin: true } });
          if (admins <= 1) return "lastAdmin";
        }

        // Les invitations encore rattachées à cette adresse ne doivent pas
        // survivre au compte (l'invitation consommée garde `usedById`, mis à
        // NULL en cascade).
        await tx.invitation.deleteMany({ where: { email: user.email } });
        await tx.user.delete({ where: { id: user.id } });
        return "deleted";
      },
      { isolationLevel: "Serializable" },
    );
  } catch {
    return { error: t("err.actionFailed") };
  }

  if (outcome === "lastAdmin") return { error: t("err.lastAdmin") };
  if (outcome === "missing") return { error: t("err.forbidden") };

  // Journalisé après la suppression : le compte n'existe plus, donc pas de
  // userId (la trace ne doit pas conserver de donnée personnelle).
  await logEvent({
    level: "warn",
    source: "admin",
    message: "Compte supprimé par son propriétaire",
    userId: null,
    meta: { selfService: true },
  });

  await deleteSession();
  redirect("/login?deleted=1");
}
