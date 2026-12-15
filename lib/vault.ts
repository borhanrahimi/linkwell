// v2.6 "A private vault": locking and unlocking links in the browser.
//
// How it fits together (the design is in docs/DECISIONS.md, 2026-12-15):
//
//   vault password ──PBKDF2──► password key ──┐
//                                             ├─ each one locks a copy of ─► VAULT KEY ──AES-GCM──► every link field
//   recovery key (random) ────────────────────┘
//
// - The VAULT KEY is a random AES-256 key made once, when the vault is set up.
//   It locks every field. It never leaves the browser unlocked.
// - The server only stores a VaultRecord: two locked copies of the vault key
//   (one opened by the password, one by the recovery key) and the PBKDF2 salt.
//   With that alone, nobody can read anything.
// - Changing the password locks the same vault key again under the new
//   password; no link has to be locked again.
//
// Only the browser's own Web Crypto API (`crypto.subtle`), no home-made
// crypto and no packages. It works the same in Node 22, so it can be tested.

import type { Folder, Link } from "@/types/link";

export const VAULT_VERSION = 1;

// OWASP's 2023 advice for PBKDF2-SHA256. Saved in each VaultRecord, so it can
// be raised later without breaking vaults made before.
export const DEFAULT_ITERATIONS = 600_000;

export const MIN_PASSWORD_LENGTH = 12;

// An open vault locks itself after this long without a click, tap, key press
// or scroll (components/VaultProvider.tsx).
export const VAULT_IDLE_MINUTES = 15;

// What the server answers when it refuses a vault (app/actions.ts).
export const VAULT_INVALID = "That vault couldn't be saved. Please reload the page and try again.";
export const VAULT_EXISTS = "You already have a private vault.";
export const NO_VAULT = "Set up your private vault first.";
export const STILL_LOCKED = "Some links or folders are still locked. Please try again.";
// The server refuses readable text for an account with a vault (v2.6 step 5).
export const VAULT_ON = "Your private vault is on, so this can only be saved from the Linkwell app, where it's locked first.";
export const VAULT_CHANGED = "Your vault changed somewhere else (another tab or device). Please reload the page and try again.";

/** What the server stores for one user's vault: nothing in it is readable. */
export type VaultRecord = {
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  /** The vault key, locked with the key made from the vault password. */
  byPassword: string;
  /** The vault key, locked with the recovery key. */
  byRecoveryKey: string;
};

/** The password or recovery key was wrong (or the record was changed). */
export class WrongSecretError extends Error {
  constructor() {
    super("That password or recovery key doesn't open this vault.");
    this.name = "WrongSecretError";
  }
}

// ---------------------------------------------------------------------------
// Small helpers: bytes ⇄ text

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

// The recovery key is written down by hand, so it uses Crockford's base32:
// no I, L, O or U, case doesn't matter, and dashes and spaces are ignored.
const BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function fromBase32(text: string): Uint8Array<ArrayBuffer> | null {
  const clean = text
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) return null;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

// ---------------------------------------------------------------------------
// Locking with AES-GCM
//
// A locked value looks like "v1.<iv>.<ciphertext>". The IV is 12 random bytes,
// new for every value. GCM also checks the value wasn't changed: a wrong key
// or an edited value fails instead of giving back garbage.

const PREFIX = `v${VAULT_VERSION}.`;

async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>, context: string): Promise<string> {
  const iv = randomBytes(12);
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    key,
    data,
  );
  return `${PREFIX}${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`;
}

async function open(key: CryptoKey, locked: string, context: string): Promise<Uint8Array<ArrayBuffer>> {
  const parts = locked.split(".");
  if (parts.length !== 3 || `${parts[0]}.` !== PREFIX) throw new Error("Not a locked value");
  const opened = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64Url(parts[1]), additionalData: encoder.encode(context) },
    key,
    fromBase64Url(parts[2]),
  );
  return new Uint8Array(opened);
}

// ---------------------------------------------------------------------------
// Keys

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// Not extractable: once imported, the page's own code can use the key but
// can't read its bytes back out (so a bug can't send it anywhere).
function aesKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

// The context ties each locked copy to its purpose, so the server can't swap
// the password copy and the recovery copy, or pass one off as a link field.
const BY_PASSWORD = "vault-key:password";
const BY_RECOVERY = "vault-key:recovery";

async function openVaultKeyBytes(record: VaultRecord, secret: VaultSecret): Promise<Uint8Array<ArrayBuffer>> {
  try {
    if ("password" in secret) {
      const key = await passwordKey(secret.password, fromBase64Url(record.kdf.salt), record.kdf.iterations);
      return await open(key, record.byPassword, BY_PASSWORD);
    }
    const raw = fromBase32(secret.recoveryKey);
    if (!raw || raw.length !== 32) throw new WrongSecretError();
    return await open(await aesKey(raw), record.byRecoveryKey, BY_RECOVERY);
  } catch {
    throw new WrongSecretError();
  }
}

// ---------------------------------------------------------------------------
// What the app uses

/** Either the vault password or the recovery key: both open the vault. */
export type VaultSecret = { password: string } | { recoveryKey: string };

/** An error message for a vault password that's too weak, or null if it's fine. */
export function checkVaultPassword(password: string): string | null {
  if ([...password.trim()].length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters. A few random words are easy to remember and hard to guess.`;
  }
  return null;
}

/** The recovery key as people write it down: 13 groups of 4. */
export function formatRecoveryKey(recoveryKey: string): string {
  const clean = recoveryKey.replace(/[\s-]/g, "").toUpperCase();
  return clean.match(/.{1,4}/g)?.join("-") ?? "";
}

/**
 * Sets up a new vault. Returns what to store on the server, the recovery key
 * to show the person ONCE, and the vault key, already unlocked for this visit.
 */
export async function createVault(
  password: string,
  options: { iterations?: number } = {},
): Promise<{ record: VaultRecord; recoveryKey: string; key: CryptoKey }> {
  const problem = checkVaultPassword(password);
  if (problem) throw new Error(problem);
  const vaultKey = randomBytes(32);
  const recoveryRaw = randomBytes(32);
  const salt = randomBytes(16);
  const iterations = options.iterations ?? DEFAULT_ITERATIONS;

  const record: VaultRecord = {
    version: VAULT_VERSION,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations, salt: toBase64Url(salt) },
    byPassword: await seal(await passwordKey(password, salt, iterations), vaultKey, BY_PASSWORD),
    byRecoveryKey: await seal(await aesKey(recoveryRaw), vaultKey, BY_RECOVERY),
  };
  return { record, recoveryKey: formatRecoveryKey(toBase32(recoveryRaw)), key: await aesKey(vaultKey) };
}

/** Opens the vault with the password or the recovery key. Throws WrongSecretError. */
export async function unlockVault(record: VaultRecord, secret: VaultSecret): Promise<CryptoKey> {
  return aesKey(await openVaultKeyBytes(record, secret));
}

/**
 * A new vault password, from the old one or from the recovery key (when the
 * password is forgotten). Returns the new record to store; the recovery key
 * and every locked link stay as they are.
 */
export async function setNewPassword(
  record: VaultRecord,
  secret: VaultSecret,
  newPassword: string,
  options: { iterations?: number } = {},
): Promise<VaultRecord> {
  const problem = checkVaultPassword(newPassword);
  if (problem) throw new Error(problem);
  const vaultKey = await openVaultKeyBytes(record, secret);
  const salt = randomBytes(16);
  const iterations = options.iterations ?? DEFAULT_ITERATIONS;
  return {
    ...record,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations, salt: toBase64Url(salt) },
    byPassword: await seal(await passwordKey(newPassword, salt, iterations), vaultKey, BY_PASSWORD),
  };
}

/**
 * Locks one piece of text. `context` says what it is and whose, for example
 * `link:<id>:url`: the same text locked for another link or field won't open
 * there, so the server can't move locked values around.
 */
export async function lockText(key: CryptoKey, text: string, context: string): Promise<string> {
  return seal(key, encoder.encode(text), context);
}

/** Unlocks what lockText locked, with the same context. Throws if anything differs. */
export async function unlockText(key: CryptoKey, locked: string, context: string): Promise<string> {
  return decoder.decode(await open(key, locked, context));
}

/** True for a value lockText made (so old, readable values can be told apart). */
export function isLocked(value: string | null | undefined): boolean {
  return typeof value === "string" && /^v\d+\.[\w-]+\.[\w-]+$/.test(value);
}

// ---------------------------------------------------------------------------
// Checking a record that arrives from the browser (the server can't read it,
// but it can refuse anything that isn't shaped like one before storing it)

/** The fewest PBKDF2 rounds the server accepts, and the most (so a bad record can't freeze the browser). */
export const MIN_ITERATIONS = DEFAULT_ITERATIONS;
export const MAX_ITERATIONS = 10_000_000;

// A locked 32-byte vault key: "v1." + 16 characters of IV + "." + 64 of ciphertext.
const LOCKED_KEY = /^v1\.[\w-]{16}\.[\w-]{64}$/;
// 16 bytes of salt in base64url.
const SALT = /^[\w-]{22}$/;

/**
 * A clean copy of `value` if it's a valid VaultRecord, or null. Only the known
 * fields are copied, so nothing extra can be stored alongside them.
 */
export function parseVaultRecord(value: unknown): VaultRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const kdf = record.kdf as Record<string, unknown> | null | undefined;
  if (
    record.version !== VAULT_VERSION ||
    typeof kdf !== "object" ||
    kdf === null ||
    kdf.name !== "PBKDF2" ||
    kdf.hash !== "SHA-256" ||
    !Number.isInteger(kdf.iterations) ||
    (kdf.iterations as number) < MIN_ITERATIONS ||
    (kdf.iterations as number) > MAX_ITERATIONS ||
    typeof kdf.salt !== "string" ||
    !SALT.test(kdf.salt) ||
    typeof record.byPassword !== "string" ||
    !LOCKED_KEY.test(record.byPassword) ||
    typeof record.byRecoveryKey !== "string" ||
    !LOCKED_KEY.test(record.byRecoveryKey)
  ) {
    return null;
  }
  return {
    version: VAULT_VERSION,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: kdf.iterations as number, salt: kdf.salt },
    byPassword: record.byPassword,
    byRecoveryKey: record.byRecoveryKey,
  };
}

// ---------------------------------------------------------------------------
// Locking a whole link or folder (v2.6 step 3)
//
// Each field is locked on its own, tied to its link and field. `null` stays
// null (so the server can tell a link has no note, but not what a note says).
// The tags are locked together, as one JSON list, stored as the only item of
// the `tags` column (docs/DECISIONS.md, 2026-12-15).

export type LinkFields = {
  url: string;
  title: string | null;
  note: string | null;
  image: string | null;
  tags: string[];
};

/** The same fields, locked: what the server stores for a locked link. */
export type LockedLinkFields = {
  url: string;
  title: string | null;
  note: string | null;
  image: string | null;
  tags: [string];
};

const linkContext = (id: string, field: keyof LinkFields) => `link:${id}:${field}`;
const folderContext = (id: string) => `folder:${id}:name`;

async function lockOrNull(key: CryptoKey, value: string | null, context: string) {
  return value === null ? null : lockText(key, value, context);
}

async function unlockOrNull(key: CryptoKey, value: string | null, context: string) {
  return value === null ? null : unlockText(key, value, context);
}

export async function lockLinkFields(key: CryptoKey, id: string, link: LinkFields): Promise<LockedLinkFields> {
  const [url, title, note, image, tags] = await Promise.all([
    lockText(key, link.url, linkContext(id, "url")),
    lockOrNull(key, link.title, linkContext(id, "title")),
    lockOrNull(key, link.note, linkContext(id, "note")),
    lockOrNull(key, link.image, linkContext(id, "image")),
    lockText(key, JSON.stringify(link.tags), linkContext(id, "tags")),
  ]);
  return { url, title, note, image, tags: [tags] };
}

export async function unlockLinkFields(key: CryptoKey, id: string, locked: LockedLinkFields): Promise<LinkFields> {
  const [url, title, note, image, tags] = await Promise.all([
    unlockText(key, locked.url, linkContext(id, "url")),
    unlockOrNull(key, locked.title, linkContext(id, "title")),
    unlockOrNull(key, locked.note, linkContext(id, "note")),
    unlockOrNull(key, locked.image, linkContext(id, "image")),
    unlockText(key, locked.tags[0], linkContext(id, "tags")),
  ]);
  const list: unknown = JSON.parse(tags);
  return { url, title, note, image, tags: Array.isArray(list) ? list.filter((tag) => typeof tag === "string") : [] };
}

export function lockFolderName(key: CryptoKey, id: string, name: string): Promise<string> {
  return lockText(key, name, folderContext(id));
}

export function unlockFolderName(key: CryptoKey, id: string, locked: string): Promise<string> {
  return unlockText(key, locked, folderContext(id));
}

// ---------------------------------------------------------------------------
// Checking locked rows that arrive from the browser
//
// The server can't read them, so it checks what it can: real ids, values that
// look locked, and sizes no bigger than the longest allowed readable value
// could become once locked.

/** How long the locked form of `chars` characters can be (UTF-8 is at most 4 bytes a character). */
export function lockedMaxLength(chars: number): number {
  const bytes = chars * 4 + 16; // + the 16-byte GCM tag
  return PREFIX.length + 16 + 1 + Math.ceil((bytes * 4) / 3);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function lockedWithin(value: unknown, chars: number): value is string {
  return typeof value === "string" && isLocked(value) && value.length <= lockedMaxLength(chars);
}

function lockedOrNullWithin(value: unknown, chars: number): value is string | null {
  return value === null || lockedWithin(value, chars);
}

// The limits a readable link has (lib/links.ts), repeated as numbers here so
// this file stays free of app imports. A test checks they match.
export const LOCKED_LIMITS = { url: 2048, title: 500, note: 500, image: 2048, tags: 20 * (50 + 3) + 2, folderName: 100 };

export type LockedLinkRow = LockedLinkFields & { id: string };
export type LockedFolderRow = { id: string; name: string };

/** A clean copy of one locked link from the browser, or null if anything about it is off. */
export function cleanLockedLink(value: unknown): LockedLinkRow | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const tags = row.tags;
  if (
    typeof row.id !== "string" ||
    !UUID.test(row.id) ||
    !lockedWithin(row.url, LOCKED_LIMITS.url) ||
    !lockedOrNullWithin(row.title, LOCKED_LIMITS.title) ||
    !lockedOrNullWithin(row.note, LOCKED_LIMITS.note) ||
    !lockedOrNullWithin(row.image, LOCKED_LIMITS.image) ||
    !Array.isArray(tags) ||
    tags.length !== 1 ||
    !lockedWithin(tags[0], LOCKED_LIMITS.tags)
  ) {
    return null;
  }
  return { id: row.id, url: row.url, title: row.title, note: row.note, image: row.image, tags: [tags[0]] };
}

/** A clean copy of one locked folder from the browser, or null. */
export function cleanLockedFolder(value: unknown): LockedFolderRow | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !UUID.test(row.id) || !lockedWithin(row.name, LOCKED_LIMITS.folderName)) {
    return null;
  }
  return { id: row.id, name: row.name };
}

/** How many links and folders the browser locks and sends back at a time. */
export const LOCK_BATCH_SIZE = 100;

// ---------------------------------------------------------------------------
// The app's own shapes (v2.6 step 5): a Link or Folder as the server sends it,
// opened in the browser, and a new link locked before it's sent.

/** A link as the page shows it. Rows that aren't locked (yet) come back as they are. */
export async function unlockLink(key: CryptoKey, link: Link): Promise<Link> {
  if (!link.locked) return link;
  const fields = await unlockLinkFields(key, link.id, {
    url: link.url,
    title: link.title ?? null,
    note: link.note ?? null,
    image: link.image ?? null,
    tags: [link.tags?.[0] ?? ""],
  });
  const opened: Link = { ...link };
  delete opened.locked;
  return {
    ...opened,
    url: fields.url,
    title: fields.title ?? undefined,
    note: fields.note ?? undefined,
    // "" means the page had none: the same as no picture (as in toLink).
    image: fields.image || undefined,
    tags: fields.tags,
  };
}

export async function unlockFolder(key: CryptoKey, folder: Folder): Promise<Folder> {
  if (!folder.locked) return folder;
  const opened: Folder = { ...folder, name: await unlockFolderName(key, folder.id, folder.name) };
  delete opened.locked;
  return opened;
}

/** What the server stores for a new locked link (saveLockedLink). */
export type NewLockedLink = LockedLinkRow & { createdAt: string; folderId: string | null };

export async function lockNewLink(key: CryptoKey, link: Link): Promise<NewLockedLink> {
  const locked = await lockLinkFields(key, link.id, {
    url: link.url,
    title: link.title ?? null,
    note: link.note ?? null,
    image: null,
    tags: link.tags ?? [],
  });
  return { id: link.id, ...locked, createdAt: link.createdAt, folderId: link.folderId ?? null };
}

/** The Edit form's fields, locked (saveLockedDetails). */
export type LockedDetails = { title: string | null; note: string | null; tags: [string] };

export async function lockDetails(key: CryptoKey, id: string, details: { title?: string; note?: string; tags: string[] }): Promise<LockedDetails> {
  const [title, note, tags] = await Promise.all([
    lockOrNull(key, details.title ?? null, linkContext(id, "title")),
    lockOrNull(key, details.note ?? null, linkContext(id, "note")),
    lockText(key, JSON.stringify(details.tags), linkContext(id, "tags")),
  ]);
  return { title, note, tags: [tags] };
}

/** A clean copy of locked Edit-form fields from the browser, or null. */
export function cleanLockedDetails(value: unknown): LockedDetails | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const tags = row.tags;
  if (
    !lockedOrNullWithin(row.title, LOCKED_LIMITS.title) ||
    !lockedOrNullWithin(row.note, LOCKED_LIMITS.note) ||
    !Array.isArray(tags) ||
    tags.length !== 1 ||
    !lockedWithin(tags[0], LOCKED_LIMITS.tags)
  ) {
    return null;
  }
  return { title: row.title, note: row.note, tags: [tags[0]] };
}
