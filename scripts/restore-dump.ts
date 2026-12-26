/**
 * Restaure une sauvegarde PostgreSQL (`.dump`) dans la base cible.
 *
 *   pnpm db:restore chemin/vers/statisfy-<horodatage>.dump
 *
 * Un dump de sécurité de l'état actuel est créé avant d'écraser ; si cette
 * sauvegarde échoue, la restauration est abandonnée.
 * Nécessite `pg_restore` (paquet `postgresql-client`).
 */
import "dotenv/config";
import fs from "node:fs";
import { restoreWithSafetyBackup } from "../src/lib/backup";

async function main() {
  const file = process.argv[2];
  if (!file) {
    throw new Error("Usage : pnpm db:restore <fichier.dump>");
  }
  if (!fs.existsSync(file)) {
    throw new Error(`Fichier introuvable : ${file}`);
  }

  console.log(`→ Sauvegarde de l'état actuel puis restauration de ${file}…`);
  const backup = await restoreWithSafetyBackup(file);
  console.log(`  ${backup.file} → ${backup.directory}`);
  console.log("Terminé.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
