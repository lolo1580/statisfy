import fs from "node:fs";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { getOptionalAdmin } from "@/lib/auth/dal";
import { hasValidSyncToken } from "@/lib/auth/sync-token";
import { backupFilePath } from "@/lib/backup";

export const dynamic = "force-dynamic";

/** Télécharge une sauvegarde serveur (`/backups/statisfy-*.dump`). */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ file: string }> },
) {
  const admin = await getOptionalAdmin();
  const authorized =
    admin !== null || hasValidSyncToken(request.headers.get("authorization"));
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { file } = await params;
  const path = backupFilePath(file);
  if (!path || !fs.existsSync(path)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const stream = fs.createReadStream(path);
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
