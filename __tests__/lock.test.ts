import { describe, expect, test } from "vitest";
import { isLocked, lock, unlock } from "../scripts/lock-lib.mjs";

const password = "correct horse battery staple";
const backup = JSON.stringify({ version: 1, tables: { user: [{ email: "someone@example.com" }] } });

describe("locked backups", () => {
  test("unlock gives back exactly what was locked", () => {
    expect(unlock(lock(backup, password), password)).toBe(backup);
  });

  test("the locked file doesn't contain the data", () => {
    const file = lock(backup, password);
    expect(file).not.toContain("someone@example.com");
    expect(isLocked(file)).toBe(true);
    expect(isLocked(backup)).toBe(false);
  });

  test("each lock is different (its own salt and iv)", () => {
    expect(lock(backup, password)).not.toBe(lock(backup, password));
  });

  test("a wrong password fails, never returns garbage", () => {
    expect(() => unlock(lock(backup, password), "the wrong password, long enough")).toThrow(/Wrong password/);
  });

  test("a changed file fails", () => {
    const file = JSON.parse(lock(backup, password));
    const data = Buffer.from(file.data, "base64");
    data[0] ^= 1;
    file.data = data.toString("base64");
    expect(() => unlock(JSON.stringify(file), password)).toThrow(/changed or damaged/);
  });

  test("short passwords are refused", () => {
    expect(() => lock(backup, "short")).toThrow(/at least 16/);
  });

  test("settings that would use too much memory are refused", () => {
    const file = JSON.parse(lock(backup, password));
    file.kdf.N = 2 ** 30;
    expect(() => unlock(JSON.stringify(file), password)).toThrow(/settings look wrong/);
  });

  test("other files are refused", () => {
    expect(() => unlock(backup, password)).toThrow(/isn't a locked/);
    expect(() => unlock("not json", password)).toThrow(/isn't a locked/);
  });
});
