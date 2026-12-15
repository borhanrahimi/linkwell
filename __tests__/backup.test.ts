import { describe, expect, test, vi } from "vitest";
import { restoreBackup, takeBackup, TABLES } from "../scripts/backup-lib.mjs";

// A pretend database: records every query, answers counts with `count`.
function fakeDatabase(count = 0) {
  const queries: { text: string; params: unknown[] }[] = [];
  return {
    queries,
    query: vi.fn(async (text: string, params: unknown[]) => {
      queries.push({ text, params });
      return text.includes("count(*)") ? [{ count }] : [{ id: "row" }];
    }),
    transaction: vi.fn(async (list: unknown[]) => list),
  };
}

const backup = {
  version: 1,
  source: "production",
  takenAt: "2026-10-21T12:00:00.000Z",
  tables: {
    user: [{ id: "u1", name: "Sam", email: "sam@example.com", email_verified: true, created_at: "2026-10-01" }],
    // A tampered file: an extra column, and a "column name" that is really SQL.
    account: [{ id: "a1", account_id: "123", provider_id: "google", user_id: "u1", access_token: "secret", "x); drop table links; --": 1 }],
    folders: [{ id: "f1", name: "Recipes", user_id: "u1" }],
    links: [{ id: "l1", url: "https://example.com", tags: ["food"], folder_id: "f1", user_id: "u1" }],
  },
};

describe("taking a backup", () => {
  test("reads users, accounts, folders and links, but never sign-in tokens, sessions or one-time codes", async () => {
    const db = fakeDatabase();

    const result = await takeBackup(db, "test");

    expect(Object.keys(result.tables)).toEqual(["user", "account", "folders", "links", "vaults"]);
    const everything = db.queries.map((q) => q.text).join("\n");
    for (const secret of ["access_token", "refresh_token", "id_token", "password", "session", "verification", "rate_limits"]) {
      expect(everything).not.toContain(secret);
    }
    // It only reads.
    expect(db.queries.every((q) => q.text.startsWith("select "))).toBe(true);
    expect(result).toMatchObject({ version: 1, source: "test" });
  });
});

describe("restoring a backup", () => {
  test("fills an empty database in one transaction, users first, with known columns only", async () => {
    const db = fakeDatabase(0);

    expect(await restoreBackup(db, backup)).toBeNull();

    expect(db.transaction).toHaveBeenCalledTimes(1);
    const inserts = db.queries.filter((q) => q.text.startsWith("insert"));
    // This file is from before v2.6: no vaults, and nothing locked.
    expect(inserts.map((q) => q.text.match(/insert into "(\w+)"/)?.[1])).toEqual(["user", "account", "folders", "links"]);
    expect(inserts[2].params[TABLES.folders.indexOf("locked")]).toBe(false);
    expect(inserts[3].params[TABLES.links.indexOf("locked")]).toBe(false);
    // The tampered column names never reach the database; values go as parameters.
    const accountInsert = inserts[1];
    expect(accountInsert.text).not.toContain("access_token");
    expect(accountInsert.text).not.toContain("drop table");
    expect(accountInsert.params).toHaveLength(TABLES.account.length);
    expect(inserts[3].params).toContain("https://example.com");
  });

  test("a private vault goes back in after its user, so locked links can still be opened", async () => {
    const db = fakeDatabase(0);
    const record = { version: 1, byPassword: "v1.x.y" };
    const withVault = {
      ...backup,
      tables: {
        ...backup.tables,
        links: [{ ...backup.tables.links[0], url: "v1.aaa.bbb", locked: true }],
        vaults: [{ user_id: "u1", record, created_at: "2026-12-15", updated_at: "2026-12-15" }],
      },
    };

    expect(await restoreBackup(db, withVault)).toBeNull();

    const inserts = db.queries.filter((q) => q.text.startsWith("insert"));
    expect(inserts.map((q) => q.text.match(/insert into "(\w+)"/)?.[1])).toEqual(["user", "account", "folders", "links", "vaults"]);
    expect(inserts[3].params[TABLES.links.indexOf("locked")]).toBe(true);
    expect(inserts[4].params).toEqual(["u1", record, "2026-12-15", "2026-12-15"]);
  });

  test("a backup from before folders had a position puts them in at 0 (the order they were made in)", async () => {
    const db = fakeDatabase(0);

    expect(await restoreBackup(db, backup)).toBeNull();

    const folderInsert = db.queries.find((q) => q.text.startsWith('insert into "folders"'))!;
    expect(folderInsert.params[TABLES.folders.indexOf("position")]).toBe(0);
  });

  test("puts nested folders back even when a folder comes before the one it's inside", async () => {
    const db = fakeDatabase(0);
    const nested = {
      ...backup,
      tables: {
        ...backup.tables,
        folders: [
          { id: "f2", name: "Clients", parent_id: "f1", user_id: "u1" },
          { id: "f1", name: "Work", user_id: "u1", deleted_at: "2026-10-20T00:00:00.000Z" },
        ],
      },
    };

    expect(await restoreBackup(db, nested)).toBeNull();

    const folderInserts = db.queries.filter((q) => q.text.startsWith('insert into "folders"'));
    const parentColumn = TABLES.folders.indexOf("parent_id");
    expect(folderInserts.map((q) => q.params[parentColumn])).toEqual([null, null]);
    expect(folderInserts[1].params).toContain("2026-10-20T00:00:00.000Z");
    const updates = db.queries.filter((q) => q.text.startsWith('update "folders"'));
    expect(updates).toHaveLength(1);
    expect(updates[0].params).toEqual(["f1", null, "f2"]);
  });

  test("refuses a database that already has data, and changes nothing", async () => {
    const db = fakeDatabase(3);

    expect(await restoreBackup(db, backup)).toMatch(/already has data/);
    expect(db.transaction).not.toHaveBeenCalled();
    expect(db.queries.some((q) => q.text.startsWith("insert"))).toBe(false);
  });

  test("refuses a file that isn't a Linkwell backup", async () => {
    const db = fakeDatabase(0);

    expect(await restoreBackup(db, { hello: "world" })).toMatch(/isn't a Linkwell backup/);
    expect(await restoreBackup(db, { ...backup, tables: { user: [] } })).toMatch(/no "account" table/);
    expect(db.transaction).not.toHaveBeenCalled();
  });
});
