// npm run backup: saves Linkwell's data to backups/linkwell-<source>-<date>.json.
// Reads the real database (PROD_DATABASE_URL in .env.local) by default;
// `npm run backup -- --from test` reads the test database instead.
// `--lock` saves it locked with BACKUP_PASSWORD instead (…json.locked), and
// never writes the readable file: that's how the weekly GitHub job runs it
// (.github/workflows/backup.yml). `npm run unlock-backup` opens one.
// It only reads: nothing in the database changes.
import { mkdirSync, writeFileSync } from "node:fs";
import nextEnv from "@next/env";
import { neon } from "@neondatabase/serverless";
import { countRows, takeBackup } from "./backup-lib.mjs";
import { lock, MIN_PASSWORD_LENGTH } from "./lock-lib.mjs";

nextEnv.loadEnvConfig(process.cwd());

const source = process.argv.includes("--from") ? process.argv[process.argv.indexOf("--from") + 1] : "production";
const variable = { production: "PROD_DATABASE_URL", test: "E2E_DATABASE_URL" }[source];
if (!variable || !process.env[variable]) {
  console.error(`Can't back up "${source}": ${variable ?? "PROD_DATABASE_URL or E2E_DATABASE_URL"} isn't set in .env.local.`);
  process.exit(1);
}
const locked = process.argv.includes("--lock");
const password = process.env.BACKUP_PASSWORD;
// Checked before reading the database, so a missing password costs nothing.
if (locked && (!password || password.length < MIN_PASSWORD_LENGTH)) {
  console.error(`--lock needs BACKUP_PASSWORD, at least ${MIN_PASSWORD_LENGTH} characters.`);
  process.exit(1);
}

const backup = await takeBackup(neon(process.env[variable]), source);
mkdirSync("backups", { recursive: true });
const name = `backups/linkwell-${source}-${backup.takenAt.slice(0, 10)}.json`;
const text = JSON.stringify(backup, null, 2);

if (locked) {
  const file = `${name}.locked`;
  writeFileSync(file, lock(text, password), { mode: 0o600 });
  // No row counts: GitHub's job logs are public, and they'd say how many people use Linkwell.
  console.log(`Saved ${file} (locked)`);
  process.exit(0);
}

// Only you can read the file: it holds people's emails and links.
writeFileSync(name, text, { mode: 0o600 });
console.log(`Saved ${name}`);
console.table(countRows(backup));
console.log("Keep a copy somewhere other than this computer too (an external drive or your own cloud storage).");
