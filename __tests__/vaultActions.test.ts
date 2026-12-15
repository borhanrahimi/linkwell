// @vitest-environment node
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { createLockedFolder, renameLockedFolder, saveLockedDetails, saveLockedLink, deleteFolder, moveFolder, restoreFolder, removeLink } from "@/app/actions";
import { createVault, unlockFolderName, unlockLink, type NewLockedLink } from "@/lib/vault";
import { makeVaultActions, VAULT_CHECKS_OFF } from "@/lib/vaultActions";
import type { Folder } from "@/types/link";

// The real locking runs; only the server is faked. What matters: nothing
// readable is sent, and folder names are checked here, since the server can't.

vi.mock("@/app/actions", () => ({
  saveLockedLink: vi.fn(async () => null),
  saveLockedLinks: vi.fn(async (rows: unknown[]) => rows.length),
  saveLockedDetails: vi.fn(async () => null),
  createLockedFolder: vi.fn(async (id: string, name: string, parentId: string | null) => ({ id, name, parentId: parentId ?? undefined, color: "blue", locked: true })),
  renameLockedFolder: vi.fn(async () => null),
  moveFolder: vi.fn(async () => null),
  deleteFolder: vi.fn(async () => {}),
  restoreFolder: vi.fn(async (id: string) => ({ id, name: "v1.locked.name", locked: true })),
  removeLink: vi.fn(async () => {}),
  // The rest of the links page's actions (components/LinkActions.tsx).
  ...Object.fromEntries(
    ["checkAllLinks", "createFolder", "deleteForever", "emptyTrash", "importLinks", "markLinksRead", "moveLinksToFolder", "moveToFolder", "removeLinks", "renameFolder", "restoreLinkByUrl", "restoreLinks", "saveLink", "saveLinkDetails", "saveReadStatus", "setFolderColor", "setFolderIcon", "setFolderPinned", "setReadDates"].map((name) => [name, vi.fn()])
  ),
}));

afterEach(() => vi.clearAllMocks());

let key: CryptoKey;
beforeAll(async () => {
  ({ key } = await createVault("correct horse battery staple", { iterations: 1000 }));
});

const work: Folder = { id: "11111111-1111-4111-8111-111111111111", name: "Work" };
const clients: Folder = { id: "22222222-2222-4222-8222-222222222222", name: "Clients", parentId: work.id };
const topClients: Folder = { id: "33333333-3333-4333-8333-333333333333", name: "Clients" };

describe("saving with a vault", () => {
  test("a new link is checked, locked, and shown as typed", async () => {
    const actions = makeVaultActions(key, [work], []);
    const result = await actions.saveLink({ id: "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f", url: " https://example.com/x ", title: "Mine", tags: ["a"], createdAt: "2026-12-15T10:00:00.000Z", folderId: work.id });
    expect(result).toMatchObject({ url: "https://example.com/x", title: "Mine", folderId: work.id });
    const sent = vi.mocked(saveLockedLink).mock.calls[0][0] as NewLockedLink;
    expect(JSON.stringify(sent)).not.toMatch(/example|Mine/);
    expect(await unlockLink(key, { ...sent, title: sent.title!, note: undefined, image: undefined, folderId: undefined, locked: true })).toMatchObject({ url: "https://example.com/x", title: "Mine", tags: ["a"] });
  });

  test("a link that isn't a web address never leaves the browser", async () => {
    const actions = makeVaultActions(key, [], []);
    expect(await actions.saveLink({ id: "", url: "javascript:alert(1)", createdAt: "" })).toMatch(/Only web links/);
    expect(saveLockedLink).not.toHaveBeenCalled();
  });

  test("edited details are cleaned and sent locked", async () => {
    const actions = makeVaultActions(key, [], []);
    expect(await actions.saveLinkDetails("5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f", { title: " T ", tags: "B, b", note: "" })).toEqual({ title: "T", tags: ["b"], note: undefined });
    expect(JSON.stringify(vi.mocked(saveLockedDetails).mock.calls[0])).not.toMatch(/"T"|"b"/);
  });

  test("Check links explains it's off", async () => {
    expect(await makeVaultActions(key, [], []).checkAllLinks()).toBe(VAULT_CHECKS_OFF);
  });

  test("everything without words in it goes to the usual actions", async () => {
    await makeVaultActions(key, [], []).removeLink("x");
    expect(removeLink).toHaveBeenCalledWith("x");
  });
});

describe("folders with a vault", () => {
  test("a new folder is named here, locked for its own id", async () => {
    const actions = makeVaultActions(key, [work], []);
    const folder = await actions.createFolder("Taxes", work.id);
    if (typeof folder === "string") throw new Error(folder);
    expect(folder).toMatchObject({ name: "Taxes", parentId: work.id });
    expect(folder.locked).toBeUndefined();
    const [id, lockedName] = vi.mocked(createLockedFolder).mock.calls[0];
    expect(id).toBe(folder.id);
    expect(await unlockFolderName(key, id, lockedName)).toBe("Taxes");
  });

  test("a name that's taken is refused before the server, which can't tell", async () => {
    const actions = makeVaultActions(key, [work, clients], []);
    expect(await actions.createFolder("work")).toBe('You already have a folder called "work".');
    expect(await actions.createFolder("Clients", work.id)).toBe(`There's already a folder called "Clients" in Work.`);
    expect(await actions.renameFolder(clients.id, " clients ")).toBeNull();
    expect(createLockedFolder).not.toHaveBeenCalled();
  });

  test("renaming sends the new name locked, and later checks know it", async () => {
    const actions = makeVaultActions(key, [work], []);
    expect(await actions.renameFolder(work.id, "Job")).toBeNull();
    const [id, lockedName] = vi.mocked(renameLockedFolder).mock.calls[0];
    expect(await unlockFolderName(key, id, lockedName)).toBe("Job");
    expect(await actions.createFolder("Job")).toBe('You already have a folder called "Job".');
  });

  test("moving into a folder with the same name there is refused", async () => {
    const actions = makeVaultActions(key, [work, clients, topClients], []);
    expect(await actions.moveFolder(topClients.id, work.id)).toBe(`There's already a folder called "Clients" in Work.`);
    expect(moveFolder).not.toHaveBeenCalled();
  });

  test("deleting a folder renames a folder moving up next to one with its name", async () => {
    const actions = makeVaultActions(key, [work, clients, topClients], []);
    await actions.deleteFolder(work.id);
    expect(deleteFolder).toHaveBeenCalledWith(work.id);
    const [id, lockedName] = vi.mocked(renameLockedFolder).mock.calls[0];
    expect(id).toBe(clients.id);
    expect(await unlockFolderName(key, id, lockedName)).toBe("Clients (2)");
  });

  test("a restored folder comes back with its name, made free if it's taken now", async () => {
    const trashedWork = { ...work, deletedAt: "2026-12-15T10:00:00.000Z" };
    const actions = makeVaultActions(key, [{ id: "44444444-4444-4444-8444-444444444444", name: "Work" }], [trashedWork]);
    const result = await actions.restoreFolder(work.id);
    expect(result).toMatchObject({ id: work.id, name: "Work (2)" });
    expect(restoreFolder).toHaveBeenCalledWith(work.id);
    expect(renameLockedFolder).toHaveBeenCalledTimes(1);
  });
});
