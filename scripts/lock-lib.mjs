// Locks a backup with a password, so the weekly backups can be kept on
// GitHub (a public repo: anyone signed in can download a run's files) without
// anyone else being able to read them. Used by backup.mjs --lock and
// unlock-backup.mjs (and the unit tests).
//
// Only Node's own crypto, no home-made parts:
// - scrypt turns the password into a key. It's slow on purpose, so guessing
//   passwords costs a lot; each file gets its own random salt.
// - AES-256-GCM locks the data. It also notices any change to the file: a
//   wrong password and a tampered file both fail to unlock, never "succeed"
//   with garbage.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

export const LOCKED_FORMAT = "linkwell-locked-backup";
const LOCK_VERSION = 1;

// scrypt's settings: N=2^16 uses about 64 MB and a fraction of a second per
// try. Saved in each file, so they can grow later and old files still open.
const SCRYPT = { N: 2 ** 16, r: 8, p: 1 };

// Long enough that guessing isn't worth trying, even with scrypt's help.
export const MIN_PASSWORD_LENGTH = 16;

function keyFrom(password, salt, { N, r, p }) {
  return scryptSync(password, salt, 32, { N, r, p, maxmem: 256 * N * r });
}

// text: the backup's JSON. Returns the locked file's contents (JSON too, so it
// says what it is when opened).
export function lock(text, password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(password, salt, SCRYPT), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return JSON.stringify({
    format: LOCKED_FORMAT,
    version: LOCK_VERSION,
    kdf: { name: "scrypt", ...SCRYPT, salt: salt.toString("base64") },
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  });
}

export function isLocked(fileText) {
  try {
    return JSON.parse(fileText)?.format === LOCKED_FORMAT;
  } catch {
    return false;
  }
}

// Returns the backup's JSON text, or throws with a message meant for people.
export function unlock(fileText, password) {
  let file;
  try {
    file = JSON.parse(fileText);
  } catch {
    throw new Error("This isn't a locked Linkwell backup.");
  }
  if (file?.format !== LOCKED_FORMAT) throw new Error("This isn't a locked Linkwell backup.");
  if (file.version !== LOCK_VERSION || file.kdf?.name !== "scrypt") {
    throw new Error("This locked backup is from a newer version of Linkwell.");
  }
  const { N, r, p } = file.kdf;
  // Refuse settings that would make scrypt eat the computer's memory.
  if (![N, r, p].every(Number.isInteger) || N > 2 ** 20 || r > 16 || p > 4) {
    throw new Error("This locked backup's settings look wrong.");
  }
  try {
    const key = keyFrom(password, Buffer.from(file.kdf.salt, "base64"), { N, r, p });
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(file.iv, "base64"));
    decipher.setAuthTag(Buffer.from(file.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(file.data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Wrong password, or the file was changed or damaged.");
  }
}
