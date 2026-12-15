// @vitest-environment node
// (Node's Web Crypto is the same API the browser has; jsdom doesn't provide it.)
import { describe, expect, test } from "vitest";
import {
  DEFAULT_ITERATIONS,
  MAX_ITERATIONS,
  WrongSecretError,
  checkVaultPassword,
  createVault,
  formatRecoveryKey,
  isLocked,
  lockText,
  parseVaultRecord,
  LOCKED_LIMITS,
  cleanLockedFolder,
  cleanLockedLink,
  lockFolderName,
  lockLinkFields,
  lockedMaxLength,
  unlockFolderName,
  unlockLinkFields,
  cleanLockedDetails,
  lockDetails,
  lockNewLink,
  unlockFolder,
  unlockLink,
  setNewPassword,
  unlockText,
  unlockVault,
} from "../lib/vault";
import { FOLDER_NAME_MAX_LENGTH, NOTE_MAX_LENGTH, TAGS_MAX, TAG_MAX_LENGTH, TITLE_MAX_LENGTH, URL_MAX_LENGTH } from "../lib/links";

// PBKDF2 at full strength takes about half a second per try, so most tests
// use fewer rounds. One test below checks the real default.
const fast = { iterations: 1_000 };
const password = "correct horse battery staple";
const url = "https://example.com/a-secret-page?with=query";

describe("the vault password", () => {
  test("short passwords are refused, with a reason", () => {
    expect(checkVaultPassword("hunter2")).toMatch(/at least 12/);
    expect(checkVaultPassword("            ")).toMatch(/at least 12/);
    expect(checkVaultPassword(password)).toBeNull();
  });

  test("a vault can't be made with a weak password", async () => {
    await expect(createVault("short", fast)).rejects.toThrow(/at least 12/);
  });
});

describe("setting up a vault", () => {
  test("the record to store holds nothing readable", async () => {
    const { record, recoveryKey } = await createVault(password, fast);
    const stored = JSON.stringify(record);
    expect(stored).not.toContain(password);
    expect(stored).not.toContain(recoveryKey.replace(/-/g, ""));
    expect(isLocked(record.byPassword)).toBe(true);
    expect(isLocked(record.byRecoveryKey)).toBe(true);
  });

  test("uses the full-strength setting unless told otherwise", async () => {
    const { record } = await createVault(password);
    expect(record.kdf).toMatchObject({ name: "PBKDF2", hash: "SHA-256", iterations: DEFAULT_ITERATIONS });
    expect(DEFAULT_ITERATIONS).toBeGreaterThanOrEqual(600_000);
  });

  test("the recovery key is 13 groups of 4 easy-to-copy characters", async () => {
    const { recoveryKey } = await createVault(password, fast);
    expect(recoveryKey).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/);
  });

  test("two vaults with the same password look nothing alike", async () => {
    const a = await createVault(password, fast);
    const b = await createVault(password, fast);
    expect(a.record.kdf.salt).not.toBe(b.record.kdf.salt);
    expect(a.record.byPassword).not.toBe(b.record.byPassword);
    expect(a.recoveryKey).not.toBe(b.recoveryKey);
  });
});

describe("locking and unlocking", () => {
  test("text comes back exactly as it was, emoji and all", async () => {
    const { key } = await createVault(password, fast);
    for (const text of [url, "", "Notes 📝 with ünïcödé", "x".repeat(5000)]) {
      const locked = await lockText(key, text, "link:1:url");
      expect(isLocked(locked)).toBe(true);
      expect(await unlockText(key, locked, "link:1:url")).toBe(text);
    }
  });

  test("the same text locks differently every time", async () => {
    const { key } = await createVault(password, fast);
    expect(await lockText(key, url, "link:1:url")).not.toBe(await lockText(key, url, "link:1:url"));
  });

  test("a locked value doesn't open as another link or another field", async () => {
    const { key } = await createVault(password, fast);
    const locked = await lockText(key, url, "link:1:url");
    await expect(unlockText(key, locked, "link:2:url")).rejects.toThrow();
    await expect(unlockText(key, locked, "link:1:title")).rejects.toThrow();
  });

  test("a changed locked value fails instead of giving back garbage", async () => {
    const { key } = await createVault(password, fast);
    const locked = await lockText(key, url, "link:1:url");
    // Change one character in the middle of the ciphertext (the last one can
    // be padding bits that don't change any byte).
    const middle = locked.length - 20;
    const changed = locked.slice(0, middle) + (locked[middle] === "A" ? "B" : "A") + locked.slice(middle + 1);
    await expect(unlockText(key, changed, "link:1:url")).rejects.toThrow();
  });

  test("another person's vault key can't open it", async () => {
    const mine = await createVault(password, fast);
    const theirs = await createVault(password, fast);
    const locked = await lockText(mine.key, url, "link:1:url");
    await expect(unlockText(theirs.key, locked, "link:1:url")).rejects.toThrow();
  });

  test("ordinary, readable values aren't mistaken for locked ones", () => {
    expect(isLocked(url)).toBe(false);
    expect(isLocked("v1.0 release notes")).toBe(false);
    expect(isLocked(null)).toBe(false);
    expect(isLocked(undefined)).toBe(false);
  });
});

describe("opening the vault on a later visit", () => {
  test("the password opens it", async () => {
    const { record, key } = await createVault(password, fast);
    const locked = await lockText(key, url, "link:1:url");
    const again = await unlockVault(record, { password });
    expect(await unlockText(again, locked, "link:1:url")).toBe(url);
  });

  test("a wrong password fails safely", async () => {
    const { record } = await createVault(password, fast);
    await expect(unlockVault(record, { password: "correct horse battery stapler" })).rejects.toBeInstanceOf(WrongSecretError);
  });

  test("the recovery key opens it, however it's typed", async () => {
    const { record, key, recoveryKey } = await createVault(password, fast);
    const locked = await lockText(key, url, "link:1:url");
    const typed = recoveryKey.toLowerCase().replace(/-/g, " ").replace(/0/g, "o");
    const again = await unlockVault(record, { recoveryKey: typed });
    expect(await unlockText(again, locked, "link:1:url")).toBe(url);
  });

  test("a wrong or mistyped recovery key fails safely", async () => {
    const { record, recoveryKey } = await createVault(password, fast);
    const wrong = (recoveryKey[0] === "A" ? "B" : "A") + recoveryKey.slice(1);
    await expect(unlockVault(record, { recoveryKey: wrong })).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockVault(record, { recoveryKey: "not a key!" })).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockVault(record, { recoveryKey: recoveryKey.slice(0, 20) })).rejects.toBeInstanceOf(WrongSecretError);
  });

  test("the server can't swap the two locked copies of the vault key", async () => {
    const { record, recoveryKey } = await createVault(password, fast);
    const swapped = { ...record, byPassword: record.byRecoveryKey, byRecoveryKey: record.byPassword };
    await expect(unlockVault(swapped, { password })).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockVault(swapped, { recoveryKey })).rejects.toBeInstanceOf(WrongSecretError);
  });
});

describe("a new vault password", () => {
  test("after a change, old links open with the new password, not the old one", async () => {
    const { record, key, recoveryKey } = await createVault(password, fast);
    const locked = await lockText(key, url, "link:1:url");
    const newPassword = "a whole new set of words";
    const changed = await setNewPassword(record, { password }, newPassword, fast);

    const again = await unlockVault(changed, { password: newPassword });
    expect(await unlockText(again, locked, "link:1:url")).toBe(url);
    await expect(unlockVault(changed, { password })).rejects.toBeInstanceOf(WrongSecretError);
    // The recovery key still works, and didn't change.
    expect(changed.byRecoveryKey).toBe(record.byRecoveryKey);
    await expect(unlockVault(changed, { recoveryKey })).resolves.toBeDefined();
  });

  test("a forgotten password is replaced with the recovery key", async () => {
    const { record, key, recoveryKey } = await createVault(password, fast);
    const locked = await lockText(key, url, "link:1:url");
    const changed = await setNewPassword(record, { recoveryKey }, "remembered this time", fast);
    const again = await unlockVault(changed, { password: "remembered this time" });
    expect(await unlockText(again, locked, "link:1:url")).toBe(url);
  });

  test("it can't be changed without the old password or the recovery key", async () => {
    const { record } = await createVault(password, fast);
    await expect(setNewPassword(record, { password: "guessing wrongly here" }, "a whole new set of words", fast)).rejects.toBeInstanceOf(WrongSecretError);
  });

  test("the new password has to be strong enough too", async () => {
    const { record } = await createVault(password, fast);
    await expect(setNewPassword(record, { password }, "short", fast)).rejects.toThrow(/at least 12/);
  });
});

test("formatRecoveryKey tidies a pasted key into groups of 4", () => {
  expect(formatRecoveryKey("abcd efgh-ijkl mn")).toBe("ABCD-EFGH-IJKL-MN");
});

describe("checking a record the browser sends", () => {
  test("a real record passes, unchanged", async () => {
    const { record } = await createVault(password);
    expect(parseVaultRecord(record)).toEqual(record);
    expect(parseVaultRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  test("extra fields are dropped", async () => {
    const { record } = await createVault(password);
    const sent = { ...record, password, kdf: { ...record.kdf, extra: 1 } };
    expect(parseVaultRecord(sent)).toEqual(record);
  });

  test("too few or too many rounds are refused", async () => {
    const { record } = await createVault(password, fast);
    expect(parseVaultRecord(record)).toBeNull();
    const many = { ...record, kdf: { ...record.kdf, iterations: MAX_ITERATIONS + 1 } };
    expect(parseVaultRecord(many)).toBeNull();
  });

  test("anything else is refused", async () => {
    const { record } = await createVault(password);
    for (const bad of [
      null,
      "a string",
      [],
      { ...record, version: 2 },
      { ...record, kdf: { ...record.kdf, name: "scrypt" } },
      { ...record, kdf: { ...record.kdf, iterations: 600_000.5 } },
      { ...record, kdf: { ...record.kdf, salt: "short" } },
      { ...record, byPassword: "https://example.com" },
      { ...record, byRecoveryKey: record.byRecoveryKey + "AAAA" },
      { kdf: record.kdf, byPassword: record.byPassword },
    ]) {
      expect(parseVaultRecord(bad)).toBeNull();
    }
  });
});

describe("locking a whole link or folder", () => {
  const id = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f";
  const other = "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d";
  const link = { url, title: "A secret page", note: null, image: "", tags: ["work", "später"] };

  test("every field locks and comes back as it was; null stays null", async () => {
    const { key } = await createVault(password, fast);
    const locked = await lockLinkFields(key, id, link);
    expect(locked.note).toBeNull();
    expect(locked.tags).toHaveLength(1);
    for (const value of [locked.url, locked.title, locked.image, locked.tags[0]]) {
      expect(isLocked(value)).toBe(true);
    }
    expect(JSON.stringify(locked)).not.toMatch(/secret|work|example/);
    expect(await unlockLinkFields(key, id, locked)).toEqual(link);
  });

  test("a locked link doesn't open as another link, and fields can't be swapped", async () => {
    const { key } = await createVault(password, fast);
    const locked = await lockLinkFields(key, id, link);
    await expect(unlockLinkFields(key, other, locked)).rejects.toThrow();
    await expect(unlockLinkFields(key, id, { ...locked, title: locked.url })).rejects.toThrow();
  });

  test("folder names lock and unlock, tied to their folder", async () => {
    const { key } = await createVault(password, fast);
    const locked = await lockFolderName(key, id, "Taxes 2026");
    expect(await unlockFolderName(key, id, locked)).toBe("Taxes 2026");
    await expect(unlockFolderName(key, other, locked)).rejects.toThrow();
  });

  test("the server's size limits match the readable limits", () => {
    expect(LOCKED_LIMITS).toMatchObject({ url: URL_MAX_LENGTH, title: TITLE_MAX_LENGTH, note: NOTE_MAX_LENGTH, folderName: FOLDER_NAME_MAX_LENGTH });
    expect(LOCKED_LIMITS.tags).toBeGreaterThanOrEqual(JSON.stringify(Array(TAGS_MAX).fill("x".repeat(TAG_MAX_LENGTH))).length);
  });

  test("the longest allowed value still fits once locked, even in 4-byte characters", async () => {
    const { key } = await createVault(password, fast);
    const longest = await lockText(key, "😀".repeat(TITLE_MAX_LENGTH), "x");
    expect(longest.length).toBeLessThanOrEqual(lockedMaxLength(TITLE_MAX_LENGTH));
  });

  test("the server accepts real locked rows, and copies only known fields", async () => {
    const { key } = await createVault(password, fast);
    const locked = { id, ...(await lockLinkFields(key, id, link)) };
    expect(cleanLockedLink({ ...locked, userId: "someone-else", locked: false })).toEqual(locked);
    const folder = { id, name: await lockFolderName(key, id, "Taxes") };
    expect(cleanLockedFolder({ ...folder, parentId: other })).toEqual(folder);
  });

  test("the server refuses readable text, bad ids and oversized values", async () => {
    const { key } = await createVault(password, fast);
    const locked = { id, ...(await lockLinkFields(key, id, link)) };
    for (const bad of [
      null,
      { ...locked, id: "1" },
      { ...locked, url: "https://example.com" },
      { ...locked, title: "readable" },
      { ...locked, tags: ["work"] },
      { ...locked, tags: [locked.tags[0], locked.tags[0]] },
      { ...locked, note: `v1.${"A".repeat(16)}.${"A".repeat(lockedMaxLength(NOTE_MAX_LENGTH))}` },
    ]) {
      expect(cleanLockedLink(bad)).toBeNull();
    }
    expect(cleanLockedFolder({ id, name: "Taxes" })).toBeNull();
    expect(cleanLockedFolder({ id: "x", name: locked.url })).toBeNull();
  });
});

describe("the app's links and folders, locked and opened", () => {
  const id = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f";

  test("a new link locks for the server and opens back as the same Link", async () => {
    const { key } = await createVault(password, fast);
    const link = { id, url, title: "A page", tags: ["a", "b"], createdAt: "2026-12-15T10:00:00.000Z", folderId: "f1" };
    const locked = await lockNewLink(key, link);
    expect(locked).toMatchObject({ id, createdAt: link.createdAt, folderId: "f1", image: null, note: null });
    expect(JSON.stringify(locked)).not.toMatch(/example|A page/);
    // As the server sends it back (toLink: null becomes undefined, locked: true).
    const fromServer = { id, url: locked.url, title: locked.title!, tags: locked.tags, createdAt: link.createdAt, folderId: "f1", locked: true as const };
    expect(await unlockLink(key, fromServer)).toEqual(link);
  });

  test("rows that aren't locked come back untouched", async () => {
    const { key } = await createVault(password, fast);
    const plain = { id, url, createdAt: "2026-12-15T10:00:00.000Z" };
    expect(await unlockLink(key, plain)).toBe(plain);
    const folder = { id, name: "v1.2.3" };
    expect(await unlockFolder(key, folder)).toBe(folder);
  });

  test("a locked folder opens with its name", async () => {
    const { key } = await createVault(password, fast);
    const folder = { id, name: await lockFolderName(key, id, "Taxes"), locked: true as const, color: "red" as const };
    expect(await unlockFolder(key, folder)).toEqual({ id, name: "Taxes", color: "red" });
  });

  test("edited details lock, pass the server's check, and open with the link", async () => {
    const { key } = await createVault(password, fast);
    const original = await lockNewLink(key, { id, url, createdAt: "2026-12-15T10:00:00.000Z" });
    const details = await lockDetails(key, id, { title: "New title", note: "Why I saved it", tags: ["x"] });
    expect(cleanLockedDetails({ ...details, extra: 1 })).toEqual(details);
    expect(cleanLockedDetails({ ...details, note: "readable" })).toBeNull();
    const opened = await unlockLink(key, { id, url: original.url, createdAt: "2026-12-15T10:00:00.000Z", ...details, title: details.title!, note: details.note!, locked: true });
    expect(opened).toMatchObject({ url, title: "New title", note: "Why I saved it", tags: ["x"] });
  });
});
