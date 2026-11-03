import "server-only";

import { randomToken, sha256 } from "../crypto";
import { prisma } from "../db";

export type AuthTokenType = "email_verification" | "password_reset";

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

function hash(token: string): string {
  return sha256(token);
}

/** Crée un jeton opaque ; seul son hash est stocké. */
export async function createAuthToken(
  userId: string,
  type: AuthTokenType,
  ttlMs: number,
): Promise<string> {
  const token = randomToken(32);
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { userId, type } }),
    prisma.authToken.create({
      data: {
        userId,
        type,
        tokenHash: hash(token),
        expiresAt: new Date(Date.now() + ttlMs),
      },
    }),
  ]);
  return token;
}

/** Vérifie qu'un jeton est encore utilisable, sans le consommer. */
export async function lookupAuthToken(
  token: string | null | undefined,
  type: AuthTokenType,
): Promise<{ id: string; userId: string } | null> {
  if (!token) return null;
  const row = await prisma.authToken.findUnique({
    where: { tokenHash: hash(token) },
    select: {
      id: true,
      userId: true,
      type: true,
      usedAt: true,
      expiresAt: true,
    },
  });
  if (
    !row ||
    row.type !== type ||
    row.usedAt !== null ||
    row.expiresAt.getTime() <= Date.now()
  ) {
    return null;
  }
  return { id: row.id, userId: row.userId };
}

/**
 * Consomme un jeton de façon atomique. Renvoie l'utilisateur associé ou null
 * si le jeton est inconnu, expiré, déjà utilisé ou du mauvais type.
 */
export async function consumeAuthToken(
  token: string | null | undefined,
  type: AuthTokenType,
): Promise<{ id: string; userId: string } | null> {
  if (!token) return null;
  const tokenHash = hash(token);
  const now = new Date();
  const result = await prisma.authToken.updateMany({
    where: {
      tokenHash,
      type,
      usedAt: null,
      expiresAt: { gt: now },
    },
    data: { usedAt: now },
  });
  if (result.count === 0) return null;
  const row = await prisma.authToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true },
  });
  return row;
}
