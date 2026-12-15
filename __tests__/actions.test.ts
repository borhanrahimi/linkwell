import { afterEach, describe, expect, test, vi } from "vitest";
import { checkAllLinks, createFolder, deleteFolder, deleteForever, moveFolder, emptyTrash, removeLinks, restoreFolder, restoreLinkByUrl, restoreLinks, setReadDates, renameFolder, setFolderColor, setFolderIcon, importBookmarks, importLinks, markLinksRead, moveLinksToFolder, moveToFolder, removeLink, saveLink, saveLinkDetails, saveReadStatus, saveUsername, getMyVault, saveVaultPassword, setUpVault, getRowsToLock, saveLockedRows, saveLockedLink, saveLockedLinks, saveLockedDetails, createLockedFolder, renameLockedFolder, createFolder as createFolderAction, renameFolder as renameFolderAction } from "@/app/actions";
import { countAction, getFolderAncestors, updateFolderPlace, deleteForever as deleteForeverFromTrash, emptyTrash as emptyTrashNow, findTrashedLink, countUserLinks, getLinkUrls, getTrash, restoreFolder as restoreFolderFromTrash, restoreLinks as restoreLinksFromTrash, trashFolder, trashLinks, getFolders, getLinks, insertFolder, insertLink, insertLinks, isUsernameTaken, updateFolderColor, updateFolderIcon, updateFolderName, updateLinkFolder, updateLinkReadAt, updateLinksFolder, updateLinksReadAt, updateLinkImage, updateLinkDetails, updateLinkStatus, updateUsername, getVault, insertVault, updateVaultPassword, countUnlocked, getRowsToLock as getRowsToLockFromDatabase, saveLockedRows as saveLockedRowsToDatabase, hasVault, insertLockedLinks, insertLockedFolder, updateLockedDetails, updateLockedFolderName } from "@/lib/data";
import { checkLink } from "@/lib/checkLink";
import { fetchPageInfo } from "@/lib/fetchTitle";
import { after } from "next/server";
import { getUserId } from "@/lib/session";
import { MAX_FOLDERS, MAX_LINKS, TOO_FAST, TOO_MANY_FOLDERS, TOO_MANY_LINKS } from "@/lib/limits";
import { IN_TRASH } from "@/lib/links";
import { LOCK_BATCH_SIZE, NO_VAULT, VAULT_CHANGED, VAULT_EXISTS, VAULT_INVALID, VAULT_ON, type VaultRecord } from "@/lib/vault";

vi.mock("@/lib/data", () => ({
  getLinks: vi.fn(async () => []),
  getLinkUrls: vi.fn(async () => []),
  countUserLinks: vi.fn(async () => 0),
  insertLink: vi.fn(async () => {}),
  insertLinks: vi.fn(async () => {}),
  // Rate limits: the first use in every window, unless a test says otherwise.
  countAction: vi.fn(async () => 1),
  trashLinks: vi.fn(async () => {}),
  trashFolder: vi.fn(async () => {}),
  getTrash: vi.fn(async () => ({ links: [], folders: [] })),
  findTrashedLink: vi.fn(async () => undefined),
  restoreLinks: vi.fn(async () => []),
  restoreFolder: vi.fn(async (_userId: string, id: string, name: string) => ({ id, name })),
  deleteForever: vi.fn(async () => {}),
  emptyTrash: vi.fn(async () => {}),
  getFolderAncestors: vi.fn(async () => []),
  updateFolderPlace: vi.fn(async () => {}),
  updateLinkDetails: vi.fn(async () => {}),
  updateLinkStatus: vi.fn(async () => {}),
  updateLinkReadAt: vi.fn(async () => {}),
  updateLinkFolder: vi.fn(async () => {}),
  updateLinksFolder: vi.fn(async () => {}),
  updateLinksReadAt: vi.fn(async () => {}),
  updateLinkImage: vi.fn(async () => {}),
  updateFolderName: vi.fn(async () => {}),
  updateFolderColor: vi.fn(async () => {}),
  updateFolderIcon: vi.fn(async () => {}),
  getFolders: vi.fn(async () => []),
  insertFolder: vi.fn(async (_userId: string, name: string) => ({ id: "f1", name })),
  isUsernameTaken: vi.fn(async () => false),
  updateUsername: vi.fn(async () => {}),
  getVault: vi.fn(async () => null),
  insertVault: vi.fn(async () => true),
  updateVaultPassword: vi.fn(async () => true),
  countUnlocked: vi.fn(async () => 0),
  getRowsToLock: vi.fn(async () => ({ links: [], folders: [] })),
  saveLockedRows: vi.fn(async () => {}),
  hasVault: vi.fn(async () => false),
  insertLockedLinks: vi.fn(async (_userId: string, rows: unknown[]) => rows.length),
  updateLockedDetails: vi.fn(async () => {}),
  insertLockedFolder: vi.fn(async (_userId: string, id: string, name: string) => ({ id, name, locked: true })),
  updateLockedFolderName: vi.fn(async () => {}),
}));

vi.mock("@/lib/session", () => ({
  getUserId: vi.fn(async () => "u1"),
}));

vi.mock("@/lib/checkLink", () => ({
  checkLink: vi.fn(async () => "ok"),
}));

// after() runs work once the answer is sent; here it just records the work.
vi.mock("next/server", () => ({ after: vi.fn() }));

vi.mock("@/lib/fetchTitle", () => ({
  fetchPageInfo: vi.fn(async () => ({})),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.mocked(getUserId).mockResolvedValue("u1");
});

// Shaped like a real VaultRecord (lib/vault.ts); the actions only check the shape.
const vault: VaultRecord = {
  version: 1,
  kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt: "A".repeat(22) },
  byPassword: `v1.${"B".repeat(16)}.${"C".repeat(64)}`,
  byRecoveryKey: `v1.${"D".repeat(16)}.${"E".repeat(64)}`,
};

const link = { id: "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f", url: "https://example.com", tags: [], createdAt: "2026-10-01T12:00:00.000Z" };

describe("signed out", () => {
  test("every action refuses to run and touches no data", async () => {
    vi.mocked(getUserId).mockRejectedValue(new Error("Not signed in"));

    await expect(saveLink(link)).rejects.toThrow("Not signed in");
    await expect(removeLink("1")).rejects.toThrow("Not signed in");
    await expect(saveLinkDetails("1", { title: "", tags: "", note: "" })).rejects.toThrow("Not signed in");
    await expect(saveReadStatus("1", true)).rejects.toThrow("Not signed in");
    await expect(moveToFolder("1", null)).rejects.toThrow("Not signed in");
    await expect(moveLinksToFolder([link.id], null)).rejects.toThrow("Not signed in");
    await expect(markLinksRead([link.id], true)).rejects.toThrow("Not signed in");
    await expect(importLinks([link])).rejects.toThrow("Not signed in");
    await expect(importBookmarks([])).rejects.toThrow("Not signed in");
    await expect(checkAllLinks()).rejects.toThrow("Not signed in");
    await expect(createFolder("Work")).rejects.toThrow("Not signed in");
    await expect(renameFolder("f1", "Job")).rejects.toThrow("Not signed in");
    await expect(deleteFolder("f1")).rejects.toThrow("Not signed in");
    await expect(setFolderColor("f1", "green")).rejects.toThrow("Not signed in");
    await expect(setFolderIcon("f1", "book")).rejects.toThrow("Not signed in");
    await expect(saveUsername("ada")).rejects.toThrow("Not signed in");
    await expect(removeLinks([link.id])).rejects.toThrow("Not signed in");
    await expect(restoreLinks([link.id])).rejects.toThrow("Not signed in");
    await expect(restoreLinkByUrl(link.url)).rejects.toThrow("Not signed in");
    await expect(restoreFolder("f1")).rejects.toThrow("Not signed in");
    await expect(deleteForever([link.id], [])).rejects.toThrow("Not signed in");
    await expect(emptyTrash()).rejects.toThrow("Not signed in");
    await expect(setReadDates([{ id: link.id, readAt: null }])).rejects.toThrow("Not signed in");
    await expect(getMyVault()).rejects.toThrow("Not signed in");
    await expect(setUpVault(vault)).rejects.toThrow("Not signed in");
    await expect(saveVaultPassword(vault)).rejects.toThrow("Not signed in");
    expect(getVault).not.toHaveBeenCalled();
    expect(insertVault).not.toHaveBeenCalled();
    expect(updateVaultPassword).not.toHaveBeenCalled();
    await expect(getRowsToLock()).rejects.toThrow("Not signed in");
    await expect(saveLockedRows({ links: [], folders: [] })).rejects.toThrow("Not signed in");
    expect(saveLockedRowsToDatabase).not.toHaveBeenCalled();

    expect(getLinks).not.toHaveBeenCalled();
    expect(getFolders).not.toHaveBeenCalled();
    expect(insertLink).not.toHaveBeenCalled();
    expect(insertLinks).not.toHaveBeenCalled();
    expect(trashLinks).not.toHaveBeenCalled();
    expect(insertFolder).not.toHaveBeenCalled();
    expect(trashFolder).not.toHaveBeenCalled();
    expect(updateUsername).not.toHaveBeenCalled();
    expect(updateLinkDetails).not.toHaveBeenCalled();
    expect(updateLinksFolder).not.toHaveBeenCalled();
    expect(updateLinksReadAt).not.toHaveBeenCalled();
  });
});

describe("bulk actions (Select mode, Add links)", () => {
  const a = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7a";
  const b = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7b";

  test("moves many of the user's links into one of their folders, in one update", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Recipes" }]);

    await moveLinksToFolder([a, b], "f1");

    expect(updateLinksFolder).toHaveBeenCalledWith("u1", [a, b], "f1");
  });

  test("never moves into someone else's folder", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Recipes" }]);

    await moveLinksToFolder([a], "someone-elses");

    expect(updateLinksFolder).not.toHaveBeenCalled();
  });

  test("only passes real link ids on, each once, and at most 500", async () => {
    await moveLinksToFolder([a, a, "1; drop table links", 42, b] as unknown as string[], null);
    expect(updateLinksFolder).toHaveBeenCalledWith("u1", [a, b], null);

    const many = Array.from({ length: 600 }, (_, i) => `5f0c6c1e-1b1a-4c3e-9a7e-${String(i).padStart(12, "0")}`);
    await moveLinksToFolder(many, null);
    expect(vi.mocked(updateLinksFolder).mock.calls[1][1]).toHaveLength(500);
  });

  test("marks many links read with the server's time, or unread", async () => {
    await markLinksRead([a, b], true);
    expect(updateLinksReadAt).toHaveBeenCalledWith("u1", [a, b], expect.any(Date));

    await markLinksRead([a], false);
    expect(updateLinksReadAt).toHaveBeenLastCalledWith("u1", [a], null);
  });
});

describe("saveLink", () => {
  test("saves a new link (looked for a picture, found none)", async () => {
    expect(await saveLink(link)).toEqual(link);
    expect(insertLink).toHaveBeenCalledWith("u1", { ...link, image: "" });
  });

  test("only looks for duplicates among the user's own links", async () => {
    await saveLink(link);

    expect(getLinkUrls).toHaveBeenCalledWith("u1");
  });

  test("never loads every whole link just to save one (v2.5)", async () => {
    await saveLink(link);

    expect(getLinks).not.toHaveBeenCalled();
  });

  test("spots a duplicate written differently (a host in capitals, no slash)", async () => {
    vi.mocked(getLinkUrls).mockResolvedValueOnce(["https://EXAMPLE.com"]);

    expect(await saveLink({ ...link, url: "https://example.com/" })).toBe("You already saved this link!");
  });

  test("fills in the page's title and preview picture when no title was given", async () => {
    vi.mocked(fetchPageInfo).mockResolvedValueOnce({ title: "Example Domain", image: "https://example.com/card.png" });

    const expected = { ...link, title: "Example Domain", image: "https://example.com/card.png" };
    expect(await saveLink(link)).toEqual(expected);
    expect(insertLink).toHaveBeenCalledWith("u1", expected);
    expect(after).not.toHaveBeenCalled();
  });

  test("with a typed title, saves at once and looks for the picture after answering", async () => {
    vi.mocked(fetchPageInfo).mockResolvedValueOnce({ title: "Page", image: "https://example.com/card.png" });

    expect(await saveLink({ ...link, title: "Mine" })).toMatchObject({ title: "Mine" });
    expect(fetchPageInfo).not.toHaveBeenCalled();
    // The picture is looked for later, and stored for this user's link only.
    await (vi.mocked(after).mock.calls[0][0] as () => Promise<void>)();
    expect(updateLinkImage).toHaveBeenCalledWith("u1", link.id, "https://example.com/card.png");
  });

  test("never takes a picture address from the browser", async () => {
    const sneaky = { ...link, title: "Mine", image: "https://tracker.example/pixel.gif" } as typeof link;

    expect(await saveLink(sneaky)).not.toHaveProperty("image");
    expect(insertLink).toHaveBeenCalledWith("u1", expect.not.objectContaining({ image: "https://tracker.example/pixel.gif" }));
  });

  test("saves straight into one of the user's own folders", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Recipes" }]);

    expect(await saveLink({ ...link, folderId: "f1" })).toMatchObject({ folderId: "f1" });
    expect(getFolders).toHaveBeenCalledWith("u1");
    expect(insertLink).toHaveBeenCalledWith("u1", expect.objectContaining({ folderId: "f1" }));
  });

  test("saves with no folder when the folder isn't the user's", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Recipes" }]);

    const saved = await saveLink({ ...link, folderId: "someone-elses" });

    expect(saved).not.toHaveProperty("folderId");
    expect(insertLink).toHaveBeenCalledWith("u1", expect.not.objectContaining({ folderId: "someone-elses" }));
  });

  test("keeps the title the user typed", async () => {
    expect(await saveLink({ ...link, title: "My title" })).toMatchObject({ title: "My title" });
    expect(fetchPageInfo).not.toHaveBeenCalled();
  });

  test("refuses a link that is already saved", async () => {
    vi.mocked(getLinkUrls).mockResolvedValueOnce([link.url]);

    expect(await saveLink({ ...link, id: "2" })).toBe("You already saved this link!");
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("refuses an empty link", async () => {
    expect(await saveLink({ ...link, url: "   " })).toBe("Please paste a link.");
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("refuses links that aren't web addresses", async () => {
    for (const url of ["javascript:alert(1)", "data:text/html,hi", "file:///etc/passwd", "not a link"]) {
      expect(await saveLink({ ...link, url })).toBe("Only web links (starting with http:// or https://) can be saved.");
    }
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("refuses a link that is too long", async () => {
    expect(await saveLink({ ...link, url: "https://example.com/" + "a".repeat(3000) })).toBe("That link is too long.");
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("cuts a huge title and ignores fields a new link can't have", async () => {
    const sneaky = { ...link, title: "x".repeat(5000), status: "ok", readAt: "2020-01-01T00:00:00.000Z", folderId: "someone-elses" } as typeof link;

    const saved = await saveLink(sneaky);

    expect(saved).toEqual({ ...link, title: "x".repeat(500) });
    expect(insertLink).toHaveBeenCalledWith("u1", { ...link, title: "x".repeat(500) });
  });

  test("gives a link a new id when the browser's isn't a real one", async () => {
    const saved = await saveLink({ ...link, id: "1' OR 1=1" });

    expect(typeof saved === "object" && saved.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("doesn't crash when the browser sends something that isn't a link", async () => {
    expect(await saveLink(null as never)).toBe("Please paste a link.");
    expect(await saveLink({ url: 42 } as never)).toBe("Please paste a link.");
  });
});

describe("removeLink", () => {
  test("puts the link with that id in the Trash", async () => {
    await removeLink(link.id);

    expect(trashLinks).toHaveBeenCalledWith("u1", [link.id]);
  });

  test("ignores an id that isn't a real id", async () => {
    await removeLink("1");

    expect(trashLinks).toHaveBeenCalledWith("u1", []);
  });
});

describe("the Trash", () => {
  const a = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7a";
  const b = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7b";
  const trashedFolder = { id: "f1", name: "Reading", deletedAt: "2026-10-01T12:00:00.000Z" };

  test("removeLinks puts many links in the Trash, real ids only", async () => {
    await removeLinks([a, "nope", b, a]);

    expect(trashLinks).toHaveBeenCalledWith("u1", [a, b]);
  });

  test("restoreLinks brings links back and returns them", async () => {
    vi.mocked(restoreLinksFromTrash).mockResolvedValueOnce([{ ...link, id: a }]);

    expect(await restoreLinks([a])).toEqual([{ ...link, id: a }]);
    expect(restoreLinksFromTrash).toHaveBeenCalledWith("u1", [a]);
  });

  test("restoreLinks refuses to go over the link limit", async () => {
    vi.mocked(countUserLinks).mockResolvedValueOnce(MAX_LINKS);

    expect(await restoreLinks([a])).toBe(TOO_MANY_LINKS);
    expect(restoreLinksFromTrash).not.toHaveBeenCalled();
  });

  test("saving a link that's in the Trash doesn't make a copy", async () => {
    vi.mocked(findTrashedLink).mockResolvedValueOnce({ ...link, deletedAt: "2026-10-01T12:00:00.000Z" });

    expect(await saveLink(link)).toBe(IN_TRASH);
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("restoreLinkByUrl restores the trashed link with that address", async () => {
    vi.mocked(findTrashedLink).mockResolvedValueOnce({ ...link, id: a });
    vi.mocked(restoreLinksFromTrash).mockResolvedValueOnce([{ ...link, id: a }]);

    expect(await restoreLinkByUrl(` ${link.url} `)).toEqual({ ...link, id: a });
    expect(restoreLinksFromTrash).toHaveBeenCalledWith("u1", [a]);
  });

  test("restoreLinkByUrl says so when the link isn't in the Trash", async () => {
    expect(await restoreLinkByUrl(link.url)).toBe("That link isn't in your Trash any more.");
    expect(restoreLinksFromTrash).not.toHaveBeenCalled();
  });

  test("restoreFolder brings a folder back under its own name", async () => {
    vi.mocked(getTrash).mockResolvedValueOnce({ links: [], folders: [trashedFolder] });

    expect(await restoreFolder("f1")).toEqual({ id: "f1", name: "Reading" });
    expect(restoreFolderFromTrash).toHaveBeenCalledWith("u1", "f1", "Reading", null, null);
  });

  test("restoreFolder renames it when another folder took its name", async () => {
    vi.mocked(getTrash).mockResolvedValueOnce({ links: [], folders: [trashedFolder] });
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f2", name: "reading" }]);

    await restoreFolder("f1");

    expect(restoreFolderFromTrash).toHaveBeenCalledWith("u1", "f1", "Reading (2)", null, null);
  });

  test("restoreFolder refuses a folder that isn't in the Trash, or one over the limit", async () => {
    expect(await restoreFolder("f1")).toBe("That folder isn't in your Trash any more.");

    vi.mocked(getTrash).mockResolvedValueOnce({ links: [], folders: [trashedFolder] });
    vi.mocked(getFolders).mockResolvedValueOnce(Array.from({ length: MAX_FOLDERS }, (_, i) => ({ id: `x${i}`, name: `F${i}` })));
    expect(await restoreFolder("f1")).toBe(TOO_MANY_FOLDERS);

    expect(restoreFolderFromTrash).not.toHaveBeenCalled();
  });

  test("deleteForever and emptyTrash only reach the user's own Trash, with real ids", async () => {
    await deleteForever([a, "x"], ["nope"]);
    await emptyTrash();

    expect(deleteForeverFromTrash).toHaveBeenCalledWith("u1", [a], []);
    expect(emptyTrashNow).toHaveBeenCalledWith("u1");
  });

  test("setReadDates puts back each link's own read date, never a future one", async () => {
    await setReadDates([
      { id: a, readAt: "2026-10-01T12:00:00.000Z" },
      { id: b, readAt: null },
      { id: "nope", readAt: null },
      { id: link.id, readAt: "2999-01-01T00:00:00.000Z" },
    ]);

    expect(updateLinksReadAt).toHaveBeenCalledWith("u1", [a], new Date("2026-10-01T12:00:00.000Z"));
    expect(updateLinksReadAt).toHaveBeenCalledWith("u1", [b, link.id], null);
  });

  test("importing skips links that are in the Trash", async () => {
    vi.mocked(getTrash).mockResolvedValueOnce({ links: [link], folders: [] });

    expect(await importBookmarks([{ url: link.url, tags: [] }])).toEqual({ added: 0, skipped: 1 });
  });
});

describe("saveLinkDetails", () => {
  test("cleans the details on the server, saves and returns them", async () => {
    const saved = await saveLinkDetails("1", { title: " React ", tags: "React, docs", note: " For Monday " });

    const cleaned = { title: "React", tags: ["react", "docs"], note: "For Monday" };
    expect(updateLinkDetails).toHaveBeenCalledWith("u1", "1", cleaned);
    expect(saved).toEqual(cleaned);
  });
});

describe("importLinks", () => {
  const old = { id: "old-1", url: "https://old.com", createdAt: "2026-01-01T00:00:00.000Z" };

  test("saves old links with a new id and returns them", async () => {
    const imported = await importLinks([old]);

    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({ url: "https://old.com", createdAt: old.createdAt });
    expect(imported[0].id).not.toBe("old-1");
    expect(insertLinks).toHaveBeenCalledWith("u1", imported);
  });

  test("skips links that aren't web addresses", async () => {
    expect(await importLinks([{ ...old, url: "javascript:alert(1)" }])).toEqual([]);
  });

  test("refuses more than 1000 links at once", async () => {
    const many = Array.from({ length: 1001 }, (_, i) => ({ ...old, url: `https://old.com/${i}` }));

    await expect(importLinks(many)).rejects.toThrow("Too many links");
    expect(insertLinks).not.toHaveBeenCalled();
  });

  test("gives links saved before tags existed an empty tag list", async () => {
    const imported = await importLinks([old]);

    expect(imported[0].tags).toEqual([]);
  });

  test("skips links that are already in the database", async () => {
    vi.mocked(getLinkUrls).mockResolvedValueOnce([link.url]);

    expect(await importLinks([{ ...old, url: "https://example.com" }])).toEqual([]);
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("imports the same url only once", async () => {
    expect(await importLinks([old, { ...old, id: "old-2" }])).toHaveLength(1);
  });

  test("skips links with an empty url", async () => {
    expect(await importLinks([{ ...old, url: " " }])).toEqual([]);
  });
});

describe("checkAllLinks", () => {
  const dead = { ...link, id: "2", url: "https://dead.example" };

  test("checks every link and saves each result", async () => {
    vi.mocked(getLinks).mockResolvedValueOnce([link, dead]);
    vi.mocked(checkLink).mockImplementation(async (url) => (url === dead.url ? "broken" : "ok"));

    await checkAllLinks();

    expect(updateLinkStatus).toHaveBeenCalledWith("u1", link.id, "ok");
    expect(updateLinkStatus).toHaveBeenCalledWith("u1", "2", "broken");
  });

  test("returns the links fresh from the database", async () => {
    const checked = [{ ...link, status: "ok" as const }];
    vi.mocked(getLinks).mockResolvedValueOnce([link]).mockResolvedValueOnce(checked);

    expect(await checkAllLinks()).toEqual(checked);
  });
});

describe("saveReadStatus", () => {
  test("saves the time when a link is marked as read", async () => {
    await saveReadStatus("1", true);

    expect(updateLinkReadAt).toHaveBeenCalledWith("u1", "1", expect.any(Date));
  });

  test("clears the time when a link is marked as unread", async () => {
    await saveReadStatus("1", false);

    expect(updateLinkReadAt).toHaveBeenCalledWith("u1", "1", null);
  });
});

describe("createFolder", () => {
  test("creates a folder with a trimmed name", async () => {
    expect(await createFolder("  Work  ")).toEqual({ id: "f1", name: "Work" });
    // The first folder gets the first palette colour.
    expect(insertFolder).toHaveBeenCalledWith("u1", "Work", "blue", null);
  });

  test("refuses an empty name", async () => {
    expect(await createFolder("   ")).toBe("Please give the folder a name.");
    expect(insertFolder).not.toHaveBeenCalled();
  });

  test("refuses a name longer than 100 characters", async () => {
    expect(await createFolder("x".repeat(101))).toBe("Folder names can be at most 100 characters.");
    expect(insertFolder).not.toHaveBeenCalled();
  });

  test("treats a name that isn't text as empty", async () => {
    expect(await createFolder({ evil: true } as never)).toBe("Please give the folder a name.");
  });

  test("refuses a name that already exists, ignoring case", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Work" }]);

    expect(await createFolder("work")).toBe('You already have a folder called "work".');
    expect(insertFolder).not.toHaveBeenCalled();
  });
});

describe("moveToFolder", () => {
  test("puts the link into the folder", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Work" }]);

    await moveToFolder("1", "f1");

    expect(updateLinkFolder).toHaveBeenCalledWith("u1", "1", "f1");
  });

  test("takes the link out of any folder", async () => {
    await moveToFolder("1", null);

    expect(updateLinkFolder).toHaveBeenCalledWith("u1", "1", null);
  });

  test("refuses a folder that isn't the user's own", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "Work" }]);

    await moveToFolder("1", "someone-elses-folder");

    expect(getFolders).toHaveBeenCalledWith("u1");
    expect(updateLinkFolder).not.toHaveBeenCalled();
  });
});

describe("renameFolder", () => {
  test("refuses a name longer than 100 characters", async () => {
    expect(await renameFolder("f1", "x".repeat(101))).toBe("Folder names can be at most 100 characters.");
    expect(updateFolderName).not.toHaveBeenCalled();
  });

  test("renames the folder with a trimmed name", async () => {
    expect(await renameFolder("f1", "  Job  ")).toBeNull();
    expect(updateFolderName).toHaveBeenCalledWith("u1", "f1", "Job");
  });

  test("refuses an empty name", async () => {
    expect(await renameFolder("f1", " ")).toBe("Please give the folder a name.");
    expect(updateFolderName).not.toHaveBeenCalled();
  });

  test("refuses the name of another folder", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([
      { id: "f1", name: "Work" },
      { id: "f2", name: "Recipes" },
    ]);

    expect(await renameFolder("f1", "recipes")).toBe('You already have a folder called "recipes".');
  });

  test("allows changing only the capitals of its own name", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f1", name: "work" }]);

    expect(await renameFolder("f1", "Work")).toBeNull();
  });
});

describe("deleteFolder", () => {
  test("puts the folder in the Trash; what's inside moves up one level", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "f0", name: "Home" }, { id: "f1", name: "Work", parentId: "f0" }]);

    await deleteFolder("f1");

    expect(trashFolder).toHaveBeenCalledWith("u1", "f1", "f0", []);
  });

  test("renames a folder moving up next to one with the same name", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([
      { id: "f0", name: "Ideas" },
      { id: "f1", name: "Work" },
      { id: "f2", name: "Ideas", parentId: "f1" },
      { id: "f3", name: "Clients", parentId: "f1" },
    ]);

    await deleteFolder("f1");

    expect(trashFolder).toHaveBeenCalledWith("u1", "f1", null, [{ id: "f2", name: "Ideas (2)" }]);
  });

  test("does nothing for a folder that isn't the user's", async () => {
    await deleteFolder("f1");

    expect(trashFolder).not.toHaveBeenCalled();
  });
});

describe("folders inside folders", () => {
  const work = { id: "f1", name: "Work" };
  const clients = { id: "f2", name: "Clients", parentId: "f1" };
  const home = { id: "f3", name: "Home" };

  test("creates a folder inside one of the user's folders", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([work]);

    await createFolder("Clients", "f1");

    expect(insertFolder).toHaveBeenCalledWith("u1", "Clients", "green", "f1");
  });

  test("refuses a parent that isn't the user's", async () => {
    expect(await createFolder("Clients", "someone-elses")).toBe("That folder doesn't exist any more.");
    expect(insertFolder).not.toHaveBeenCalled();
  });

  test("names only have to be unique among neighbours", async () => {
    vi.mocked(getFolders).mockResolvedValue([work, clients, home]);

    expect(await createFolder("clients", "f1")).toBe('There\'s already a folder called "clients" in Work.');
    expect(await createFolder("Clients", "f3")).toMatchObject({ name: "Clients" });
    expect(await createFolder("Clients")).toMatchObject({ name: "Clients" });
    expect(await renameFolder("f3", "work")).toBe('You already have a folder called "work".');
    vi.mocked(getFolders).mockReset();
    vi.mocked(getFolders).mockResolvedValue([]);
  });

  test("moves a folder into another, or to the top level", async () => {
    vi.mocked(getFolders).mockResolvedValue([work, clients, home]);
    vi.mocked(getFolderAncestors).mockResolvedValueOnce([]);

    // Last in its new place, and that level numbered again.
    expect(await moveFolder("f1", "f3")).toBeNull();
    expect(updateFolderPlace).toHaveBeenCalledWith("u1", "f1", "f3", ["f1"]);
    expect(await moveFolder("f2", null)).toBeNull();
    expect(updateFolderPlace).toHaveBeenCalledWith("u1", "f2", null, ["f1", "f3", "f2"]);
    vi.mocked(getFolders).mockReset();
    vi.mocked(getFolders).mockResolvedValue([]);
  });

  test("puts a folder at a place among the others (dragging, Move up and Move down)", async () => {
    vi.mocked(getFolders).mockResolvedValue([work, clients, home]);

    // Home before Work, at the top level.
    expect(await moveFolder("f3", null, 0)).toBeNull();
    expect(updateFolderPlace).toHaveBeenCalledWith("u1", "f3", null, ["f3", "f1"]);
    // Staying where it is without a place keeps it there.
    expect(await moveFolder("f1", null)).toBeNull();
    expect(updateFolderPlace).toHaveBeenLastCalledWith("u1", "f1", null, ["f1", "f3"]);
    // A place past the end means last; something that isn't a whole number, no place.
    expect(await moveFolder("f1", null, 99)).toBeNull();
    expect(updateFolderPlace).toHaveBeenLastCalledWith("u1", "f1", null, ["f3", "f1"]);
    expect(await moveFolder("f1", null, "0" as unknown as number)).toBeNull();
    expect(updateFolderPlace).toHaveBeenLastCalledWith("u1", "f1", null, ["f1", "f3"]);
    vi.mocked(getFolders).mockReset();
    vi.mocked(getFolders).mockResolvedValue([]);
  });

  test("never puts a folder inside itself or a folder inside it (a loop)", async () => {
    vi.mocked(getFolders).mockResolvedValue([work, clients, home]);
    vi.mocked(getFolderAncestors).mockResolvedValueOnce(["f1"]);

    expect(await moveFolder("f1", "f1")).toBe("A folder can't go inside itself.");
    expect(await moveFolder("f1", "f2")).toBe("A folder can't go inside itself.");
    expect(getFolderAncestors).toHaveBeenCalledWith("u1", "f2");
    expect(updateFolderPlace).not.toHaveBeenCalled();
    vi.mocked(getFolders).mockReset();
    vi.mocked(getFolders).mockResolvedValue([]);
  });

  test("refuses a move next to a folder with the same name, or into someone else's folder", async () => {
    vi.mocked(getFolders).mockResolvedValue([work, clients, { id: "f4", name: "Clients" }]);

    expect(await moveFolder("f4", "f1")).toBe('There\'s already a folder called "Clients" in Work.');
    expect(await moveFolder("f4", "nope")).toBe("That folder doesn't exist any more.");
    expect(updateFolderPlace).not.toHaveBeenCalled();
    vi.mocked(getFolders).mockReset();
    vi.mocked(getFolders).mockResolvedValue([]);
  });

  test("restores a folder into its old parent, or the top level when that's gone", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([work]);
    vi.mocked(getTrash).mockResolvedValueOnce({ links: [], folders: [{ ...clients, deletedAt: "2026-10-01T00:00:00.000Z" }] });
    await restoreFolder("f2");
    expect(restoreFolderFromTrash).toHaveBeenCalledWith("u1", "f2", "Clients", "f1", "f1");

    vi.mocked(getTrash).mockResolvedValueOnce({ links: [], folders: [{ ...clients, deletedAt: "2026-10-01T00:00:00.000Z" }] });
    await restoreFolder("f2");
    expect(restoreFolderFromTrash).toHaveBeenCalledWith("u1", "f2", "Clients", null, "f1");
  });

  test("importing keeps nested folders: each level found or made inside the one above", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([work]);
    vi.mocked(insertFolder).mockImplementationOnce(async (_u, name, _c, parentId) => ({ id: "new", name, parentId: parentId ?? undefined }));

    await importBookmarks([{ url: "https://example.com/brief", tags: [], folderPath: ["work", "Clients"] }]);

    expect(insertFolder).toHaveBeenCalledTimes(1);
    expect(insertFolder).toHaveBeenCalledWith("u1", "Clients", "green", "f1");
    expect(insertLinks).toHaveBeenCalledWith("u1", [expect.objectContaining({ folderId: "new" })]);
  });
});

describe("saveUsername", () => {
  test("saves the username in lowercase, without the @", async () => {
    expect(await saveUsername("  @Ada_L ")).toBeNull();
    expect(isUsernameTaken).toHaveBeenCalledWith("u1", "ada_l");
    expect(updateUsername).toHaveBeenCalledWith("u1", "ada_l");
  });

  test("refuses a username that breaks the rules", async () => {
    expect(await saveUsername("a!")).toBe("Usernames need at least 3 characters.");
    expect(updateUsername).not.toHaveBeenCalled();
  });

  test("refuses a username someone else has", async () => {
    vi.mocked(isUsernameTaken).mockResolvedValueOnce(true);

    expect(await saveUsername("ada")).toBe("@ada is already taken.");
    expect(updateUsername).not.toHaveBeenCalled();
  });
});

describe("importBookmarks", () => {
  const soup = { url: "https://example.com/soup", title: "Soup", tags: ["food"], folder: "Recipes", addDate: "2020-01-01T00:00:00.000Z" };

  test("saves the links with their title, tags and date", async () => {
    const result = await importBookmarks([{ ...soup, folder: undefined }]);

    expect(result).toEqual({ added: 1, skipped: 0 });
    expect(insertLinks).toHaveBeenCalledWith("u1", [
      expect.objectContaining({ url: "https://example.com/soup", title: "Soup", tags: ["food"], createdAt: "2020-01-01T00:00:00.000Z", folderId: undefined }),
    ]);
  });

  test("makes a missing folder once, and reuses folders you have (ignoring case)", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: "w1", name: "Work" }]);

    await importBookmarks([
      soup,
      { ...soup, url: "https://example.com/bread" },
      { ...soup, url: "https://example.com/job", folder: "work" },
    ]);

    expect(insertFolder).toHaveBeenCalledTimes(1);
    // The user already has one folder (Work), so Recipes gets the second colour.
    expect(insertFolder).toHaveBeenCalledWith("u1", "Recipes", "green", null);
    const saved = vi.mocked(insertLinks).mock.calls[0][1];
    expect(saved.map((l) => l.folderId)).toEqual(["f1", "f1", "w1"]);
  });

  test("skips links you already have, and repeats in the file", async () => {
    vi.mocked(getLinkUrls).mockResolvedValueOnce(["https://example.com/soup"]);

    const result = await importBookmarks([soup, { ...soup, url: "https://example.com/a" }, { ...soup, url: "https://example.com/a" }]);

    expect(result).toEqual({ added: 1, skipped: 2 });
  });

  test("skips bookmarks that aren't web addresses", async () => {
    const result = await importBookmarks([{ ...soup, url: "javascript:alert(1)" }]);

    expect(result).toEqual({ added: 0, skipped: 1 });
    expect(insertFolder).not.toHaveBeenCalled();
  });

  test("refuses batches that are too big", async () => {
    const tooMany = Array.from({ length: 201 }, (_, i) => ({ ...soup, url: `https://example.com/${i}` }));

    await expect(importBookmarks(tooMany)).rejects.toThrow("Too many bookmarks");
    expect(insertLinks).not.toHaveBeenCalled();
  });
});

describe("setFolderColor", () => {
  test("saves a colour from the palette", async () => {
    await setFolderColor("f1", "green");

    expect(updateFolderColor).toHaveBeenCalledWith("u1", "f1", "green");
  });

  test("refuses anything else", async () => {
    await setFolderColor("f1", "rainbow; background:url(x)" as never);

    expect(updateFolderColor).not.toHaveBeenCalled();
  });
});

describe("setFolderIcon", () => {
  test("saves a drawn icon", async () => {
    await setFolderIcon("f1", "coffee");

    expect(updateFolderIcon).toHaveBeenCalledWith("u1", "f1", "coffee");
  });

  test("null takes the icon away", async () => {
    await setFolderIcon("f1", null);

    expect(updateFolderIcon).toHaveBeenCalledWith("u1", "f1", null);
  });

  test("refuses anything else", async () => {
    await setFolderIcon("f1", "<script>" as never);

    expect(updateFolderIcon).not.toHaveBeenCalled();
  });
});

describe("rate limits", () => {
  test("saveLink counts each save, and refuses when there were too many this minute", async () => {
    await saveLink(link);
    expect(countAction).toHaveBeenCalledWith("u1", "saveLink", expect.any(Date));

    vi.mocked(countAction).mockResolvedValueOnce(31);
    expect(await saveLink({ ...link, url: "https://example.com/new" })).toBe(TOO_FAST);
    expect(fetchPageInfo).not.toHaveBeenCalledWith("https://example.com/new");
  });

  test("checkAllLinks refuses a sixth check in the same hour, without visiting any link", async () => {
    vi.mocked(countAction).mockResolvedValueOnce(6);

    expect(await checkAllLinks()).toBe(TOO_FAST);
    expect(checkLink).not.toHaveBeenCalled();
  });

  test("importBookmarks says when there were too many batches this hour", async () => {
    vi.mocked(countAction).mockResolvedValueOnce(101);

    expect(await importBookmarks([{ url: "https://example.com/a", tags: [] }])).toBe(TOO_FAST);
    expect(insertLinks).not.toHaveBeenCalled();
  });
});

describe("account limits", () => {
  const full = Array.from({ length: MAX_LINKS }, (_, i) => ({ ...link, id: String(i), url: `https://example.com/${i}` }));

  test("saveLink refuses a new link when the account is full", async () => {
    vi.mocked(getLinkUrls).mockResolvedValueOnce(full.map((l) => l.url));

    expect(await saveLink({ ...link, url: "https://example.com/one-more" })).toBe(TOO_MANY_LINKS);
    expect(insertLink).not.toHaveBeenCalled();
  });

  test("importBookmarks stops at the link limit and counts the rest as skipped", async () => {
    vi.mocked(getLinkUrls).mockResolvedValueOnce(full.slice(1).map((l) => l.url));

    const result = await importBookmarks([
      { url: "https://example.com/x", tags: [] },
      { url: "https://example.com/y", tags: [] },
    ]);

    expect(result).toEqual({ added: 1, skipped: 1 });
  });

  test("createFolder refuses a folder past the limit", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce(Array.from({ length: MAX_FOLDERS }, (_, i) => ({ id: `f${i}`, name: `F${i}` })));

    expect(await createFolder("One more")).toBe(TOO_MANY_FOLDERS);
    expect(insertFolder).not.toHaveBeenCalled();
  });

  test("importBookmarks keeps links but makes no new folders past the folder limit", async () => {
    vi.mocked(getFolders).mockResolvedValueOnce(Array.from({ length: MAX_FOLDERS }, (_, i) => ({ id: `f${i}`, name: `F${i}` })));

    await importBookmarks([{ url: "https://example.com/z", tags: [], folder: "New one" }]);

    expect(insertFolder).not.toHaveBeenCalled();
    expect(vi.mocked(insertLinks).mock.calls[0][1][0].folderId).toBeUndefined();
  });
});

describe("the private vault", () => {
  test("getMyVault gives back only the signed-in user's vault", async () => {
    vi.mocked(getVault).mockResolvedValueOnce(vault);
    expect(await getMyVault()).toEqual(vault);
    expect(getVault).toHaveBeenCalledWith("u1");
  });

  test("setUpVault stores a clean copy of the record", async () => {
    expect(await setUpVault({ ...vault, extra: "dropped" } as VaultRecord)).toBeNull();
    expect(insertVault).toHaveBeenCalledWith("u1", vault);
  });

  test("setUpVault never replaces a vault that's already there", async () => {
    vi.mocked(insertVault).mockResolvedValueOnce(false);
    expect(await setUpVault(vault)).toBe(VAULT_EXISTS);
  });

  test("anything not shaped like a vault is refused before the database", async () => {
    const weak = { ...vault, kdf: { ...vault.kdf, iterations: 1000 } };
    expect(await setUpVault(weak)).toBe(VAULT_INVALID);
    expect(await setUpVault("nonsense" as unknown as VaultRecord)).toBe(VAULT_INVALID);
    expect(await saveVaultPassword({ ...vault, byPassword: "readable" })).toBe(VAULT_INVALID);
    expect(insertVault).not.toHaveBeenCalled();
    expect(updateVaultPassword).not.toHaveBeenCalled();
  });

  test("saveVaultPassword saves the new record, or says the vault changed elsewhere", async () => {
    expect(await saveVaultPassword(vault)).toBeNull();
    expect(updateVaultPassword).toHaveBeenCalledWith("u1", vault);
    vi.mocked(updateVaultPassword).mockResolvedValueOnce(false);
    expect(await saveVaultPassword(vault)).toBe(VAULT_CHANGED);
  });

  test("setting up and changing the vault are rate limited", async () => {
    vi.mocked(countAction).mockResolvedValue(11);
    expect(await setUpVault(vault)).toBe(TOO_FAST);
    expect(await saveVaultPassword(vault)).toBe(TOO_FAST);
    expect(insertVault).not.toHaveBeenCalled();
    expect(updateVaultPassword).not.toHaveBeenCalled();
    vi.mocked(countAction).mockResolvedValue(1);
  });
});

describe("locking an account's links and folders", () => {
  const locked = (n: number) => `v1.${"A".repeat(16)}.${"B".repeat(n)}`;
  const lockedLink = { id: link.id, url: locked(40), title: locked(30), note: null, image: null, tags: [locked(20)] as [string] };
  const lockedFolder = { id: "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d", name: locked(24) };

  test("only works once the account has a vault", async () => {
    expect(await getRowsToLock()).toBe(NO_VAULT);
    expect(await saveLockedRows({ links: [lockedLink], folders: [] })).toBe(NO_VAULT);
    expect(saveLockedRowsToDatabase).not.toHaveBeenCalled();
  });

  test("hands out the next batch, and how many are left", async () => {
    vi.mocked(getVault).mockResolvedValueOnce(vault);
    vi.mocked(countUnlocked).mockResolvedValueOnce(250);
    expect(await getRowsToLock()).toEqual({ links: [], folders: [], remaining: 250 });
    expect(getRowsToLockFromDatabase).toHaveBeenCalledWith("u1", LOCK_BATCH_SIZE);
  });

  test("saves locked rows, with known fields only", async () => {
    vi.mocked(getVault).mockResolvedValueOnce(vault);
    expect(await saveLockedRows({ links: [{ ...lockedLink, userId: "u2" } as typeof lockedLink], folders: [lockedFolder] })).toBeNull();
    expect(saveLockedRowsToDatabase).toHaveBeenCalledWith("u1", [lockedLink], [lockedFolder]);
  });

  test("one readable value and nothing in the batch is saved", async () => {
    vi.mocked(getVault).mockResolvedValue(vault);
    expect(await saveLockedRows({ links: [lockedLink, { ...lockedLink, url: "https://example.com" }], folders: [] })).toBe(VAULT_INVALID);
    expect(await saveLockedRows({ links: [], folders: [{ ...lockedFolder, name: "Taxes" }] })).toBe(VAULT_INVALID);
    expect(await saveLockedRows({ links: Array(LOCK_BATCH_SIZE + 1).fill(lockedLink), folders: [] })).toBe(VAULT_INVALID);
    expect(saveLockedRowsToDatabase).not.toHaveBeenCalled();
    vi.mocked(getVault).mockResolvedValue(null);
  });

  test("is rate limited", async () => {
    vi.mocked(countAction).mockResolvedValue(301);
    expect(await saveLockedRows({ links: [lockedLink], folders: [] })).toBe(TOO_FAST);
    vi.mocked(countAction).mockResolvedValue(1);
  });
});

describe("everyday use with a private vault", () => {
  const locked = (n: number) => `v1.${"A".repeat(16)}.${"B".repeat(n)}`;
  const folderId = "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d";
  const newLink = { id: link.id, url: locked(40), title: null, note: null, image: null, tags: [locked(20)] as [string], createdAt: link.createdAt, folderId };

  afterEach(() => {
    vi.mocked(hasVault).mockResolvedValue(false);
  });

  test("with a vault on, the usual actions refuse to store anything readable", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    expect(await saveLink(link)).toBe(VAULT_ON);
    await expect(saveLinkDetails(link.id, { title: "Readable", tags: "", note: "" })).rejects.toThrow(VAULT_ON);
    expect(await importLinks([link])).toEqual([]);
    expect(await importBookmarks([{ url: "https://example.com", tags: [] }])).toBe(VAULT_ON);
    expect(await createFolderAction("Taxes")).toBe(VAULT_ON);
    expect(await renameFolderAction("f1", "Taxes")).toBe(VAULT_ON);
    expect(insertLink).not.toHaveBeenCalled();
    expect(insertLinks).not.toHaveBeenCalled();
    expect(updateLinkDetails).not.toHaveBeenCalled();
    expect(insertFolder).not.toHaveBeenCalled();
    expect(updateFolderName).not.toHaveBeenCalled();
  });

  test("the locked versions only work with a vault", async () => {
    expect(await saveLockedLink(newLink)).toBe(NO_VAULT);
    expect(await saveLockedDetails(link.id, { title: null, note: null, tags: [locked(20)] })).toBe(NO_VAULT);
    expect(await createLockedFolder(folderId, locked(24))).toBe(NO_VAULT);
    expect(await renameLockedFolder(folderId, locked(24))).toBe(NO_VAULT);
    expect(insertLockedLinks).not.toHaveBeenCalled();
  });

  test("saveLockedLink stores a locked link, only into the user's own folder", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    vi.mocked(getFolders).mockResolvedValueOnce([{ id: folderId, name: locked(24) }]);
    expect(await saveLockedLink(newLink)).toBeNull();
    expect(insertLockedLinks).toHaveBeenLastCalledWith("u1", [newLink]);

    expect(await saveLockedLink({ ...newLink, folderId: "5f0c6c1e-0000-4c3e-9a7e-2d3b4c5d6e7f" })).toBeNull();
    expect(insertLockedLinks).toHaveBeenLastCalledWith("u1", [{ ...newLink, folderId: null }]);
  });

  test("saveLockedLink refuses readable text, and keeps the link limit", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    expect(await saveLockedLink({ ...newLink, url: "https://example.com" })).toBe(VAULT_INVALID);
    vi.mocked(countUserLinks).mockResolvedValueOnce(MAX_LINKS);
    expect(await saveLockedLink(newLink)).toBe(TOO_MANY_LINKS);
    expect(insertLockedLinks).not.toHaveBeenCalled();
  });

  test("saveLockedLinks takes an import batch, up to the link limit", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    vi.mocked(countUserLinks).mockResolvedValueOnce(MAX_LINKS - 1);
    const second = { ...newLink, id: "1a2b3c4d-1b1a-4c3e-9a7e-2d3b4c5d6e7f" };
    expect(await saveLockedLinks([newLink, second])).toBe(1);
    expect(vi.mocked(insertLockedLinks).mock.calls[0][1]).toHaveLength(1);
  });

  test("saveLockedDetails stores locked Edit fields; readable ones are refused", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    const details = { title: locked(30), note: null, tags: [locked(20)] as [string] };
    expect(await saveLockedDetails(link.id, details)).toBeNull();
    expect(updateLockedDetails).toHaveBeenCalledWith("u1", link.id, details);
    expect(await saveLockedDetails(link.id, { ...details, title: "Readable" })).toBe(VAULT_INVALID);
    expect(await saveLockedDetails("not-an-id", details)).toBe(VAULT_INVALID);
  });

  test("createLockedFolder makes a folder with the browser's id, inside the user's own folders only", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    expect(await createLockedFolder(folderId, locked(24))).toEqual({ id: folderId, name: locked(24), locked: true });
    expect(insertLockedFolder).toHaveBeenCalledWith("u1", folderId, locked(24), expect.any(String), null);
    expect(await createLockedFolder(folderId, locked(24), "5f0c6c1e-0000-4c3e-9a7e-2d3b4c5d6e7f")).toBe("That folder doesn't exist any more.");
    expect(await createLockedFolder(folderId, "Readable")).toBe(VAULT_INVALID);
  });

  test("renameLockedFolder stores the locked name", async () => {
    vi.mocked(hasVault).mockResolvedValue(true);
    expect(await renameLockedFolder(folderId, locked(24))).toBeNull();
    expect(updateLockedFolderName).toHaveBeenCalledWith("u1", folderId, locked(24));
    expect(await renameLockedFolder(folderId, "Readable")).toBe(VAULT_INVALID);
  });
});

test("Check links never visits a locked link's (scrambled) address", async () => {
  vi.mocked(getLinks).mockResolvedValueOnce([
    { ...link, id: "a" },
    { ...link, id: "b", url: "v1.AAAAAAAAAAAAAAAA.BBBB", locked: true },
  ]);
  await checkAllLinks();
  expect(checkLink).toHaveBeenCalledTimes(1);
  expect(checkLink).toHaveBeenCalledWith(link.url);
});

