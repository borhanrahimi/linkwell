// npm run unlock-backup -- backups/linkwell-production-<date>.json.locked
// Turns a locked backup (from the weekly GitHub job, or `npm run backup --
// --lock`) back into the normal file that `npm run restore` reads, next to it
// without ".locked". Asks for the password without showing it, or reads
// BACKUP_PASSWORD if it's set.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { unlock } from "./lock-lib.mjs";

const file = process.argv[2];
if (!file || !file.endsWith(".locked")) {
  console.error("Usage: npm run unlock-backup -- <backup file ending in .locked>");
  process.exit(1);
}
const out = file.slice(0, -".locked".length);
if (existsSync(out)) {
  console.error(`${out} already exists. Move or delete it first, so nothing gets overwritten.`);
  process.exit(1);
}

// Reads one line from the keyboard without echoing it.
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      console.error("No keyboard to ask for the password: set BACKUP_PASSWORD instead.");
      process.exit(1);
    }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let answer = "";
    stdin.on("data", function onKey(key) {
      for (const char of key) {
        if (char === "\r" || char === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onKey);
          stdout.write("\n");
          resolve(answer);
          return;
        }
        if (char === "\u0003") process.exit(130); // Ctrl+C
        if (char === "\u007f") answer = answer.slice(0, -1); // Backspace
        else answer += char;
      }
    });
  });
}

const password = process.env.BACKUP_PASSWORD || (await askHidden("Backup password: "));
try {
  const text = unlock(readFileSync(file, "utf8"), password);
  // Only you can read the file: it holds people's emails and links.
  writeFileSync(out, text, { mode: 0o600 });
  console.log(`Saved ${out}. Restore it with: npm run restore -- ${out}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
