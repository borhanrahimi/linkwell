import {
  createLockedFolder,
  getMyLockedData,
  getRowsToLock,
  getRowsToUnlock,
  saveLockedLinks,
  saveLockedRows,
  saveUnlockedRows,
  turnOffVault,
} from "@/app/actions";
import { cleanBookmark, IMPORT_BATCH_SIZE } from "@/lib/bookmarks";
import { childFolders, nextFolderColor } from "@/lib/folders";
import { MAX_FOLDERS } from "@/lib/limits";
import { normalizeUrl } from "@/lib/links";
import {
  lockFolderName,
  lockLinkFields,
  lockNewLink,
  unlockFolder,
  unlockFolderName,
  unlockLink,
  unlockLinkFields,
} from "@/lib/vault";
import type { Folder, ImportedBookmark, Link } from "@/types/link";

// v2.6 Private vault: the bigger jobs that run in the browser, with the open
// vault key. Each one goes a batch at a time and reports progress, and can
// be run again to carry on if it stopped (a closed tab, a lost connection).

type Progress = (done: number, total: number) => void;

// Each round handles at least one row, so this ends; the cap is a safety net.
const MAX_ROUNDS = 1000;

/** Locks every readable link and folder (setting the vault up, or finishing that). */
export async function lockEverything(key: CryptoKey, progress: Progress = () => {}) {
  let done = 0;
  let total = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const batch = await getRowsToLock();
    if (typeof batch === "string") throw new Error(batch);
    if (round === 0) total = batch.remaining;
    if (batch.links.length === 0 && batch.folders.length === 0) break;
    const links = await Promise.all(
      batch.links.map(async ({ id, ...fields }) => ({ id, ...(await lockLinkFields(key, id, fields)) }))
    );
    const folders = await Promise.all(
      batch.folders.map(async ({ id, name }) => ({ id, name: await lockFolderName(key, id, name) }))
    );
    const problem = await saveLockedRows({ links, folders });
    if (problem) throw new Error(problem);
    done += links.length + folders.length;
    progress(Math.min(done, total), total);
  }
}

/**
 * Turning the vault off: opens every locked link and folder and saves it
 * readable, then deletes the vault. Run again, it carries on.
 */
export async function unlockEverything(key: CryptoKey, progress: Progress = () => {}) {
  let done = 0;
  let total = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const batch = await getRowsToUnlock();
    if (typeof batch === "string") throw new Error(batch);
    if (round === 0) total = batch.remaining;
    if (batch.links.length === 0 && batch.folders.length === 0) break;
    const links = await Promise.all(batch.links.map(async ({ id, ...locked }) => ({ id, ...(await unlockLinkFields(key, id, locked)) })));
    const folders = await Promise.all(batch.folders.map(async ({ id, name }) => ({ id, name: await unlockFolderName(key, id, name) })));
    const problem = await saveUnlockedRows({ links, folders });
    if (problem) throw new Error(problem);
    done += links.length + folders.length;
    progress(Math.min(done, total), total);
  }
  const problem = await turnOffVault();
  if (problem) throw new Error(problem);
}

/** Every link, folder and Trash item, opened. */
export async function loadEverything(key: CryptoKey): Promise<{ links: Link[]; folders: Folder[]; trash: { links: Link[]; folders: Folder[] } }> {
  const data = await getMyLockedData();
  if (typeof data === "string") throw new Error(data);
  const [links, folders, trashLinks, trashFolders] = await Promise.all([
    Promise.all(data.links.map((link) => unlockLink(key, link))),
    Promise.all(data.folders.map((folder) => unlockFolder(key, folder))),
    Promise.all(data.trash.links.map((link) => unlockLink(key, link))),
    Promise.all(data.trash.folders.map((folder) => unlockFolder(key, folder))),
  ]);
  return { links, folders, trash: { links: trashLinks, folders: trashFolders } };
}

/**
 * Imports bookmarks into a vault, as the server does without one
 * (importBookmarks in app/actions.ts): links already saved (or in the Trash)
 * are skipped, and each link goes in the folder path it had, found by name
 * or made. Folders and links are locked here first.
 */
export async function importIntoVault(
  key: CryptoKey,
  bookmarks: ImportedBookmark[],
  progress: Progress = () => {}
): Promise<{ added: number; skipped: number; error?: string }> {
  const { links, folders, trash } = await loadEverything(key);
  const known = new Set([...links, ...trash.links].map((link) => normalizeUrl(link.url)));
  const tree: Folder[] = [...folders];
  let added = 0;

  for (let start = 0; start < bookmarks.length; start += IMPORT_BATCH_SIZE) {
    progress(start, bookmarks.length);
    const batch: Link[] = [];
    for (const bookmark of bookmarks.slice(start, start + IMPORT_BATCH_SIZE).map((item) => cleanBookmark(item))) {
      if (!bookmark || known.has(normalizeUrl(bookmark.url))) continue;
      known.add(normalizeUrl(bookmark.url));
      let folderId: string | undefined;
      for (const name of bookmark.folderPath ?? []) {
        const parentId = folderId ?? null;
        let folder = childFolders(tree, parentId).find((f) => f.name.toLowerCase() === name.toLowerCase());
        if (!folder && tree.length < MAX_FOLDERS) {
          const id = crypto.randomUUID();
          const made = await createLockedFolder(id, await lockFolderName(key, id, name), parentId);
          if (typeof made === "string") return { added, skipped: bookmarks.length - added, error: made };
          folder = { ...made, name, color: made.color ?? nextFolderColor(tree.length) };
          tree.push(folder);
        }
        if (!folder) break;
        folderId = folder.id;
      }
      batch.push({
        id: crypto.randomUUID(),
        url: bookmark.url,
        title: bookmark.title,
        tags: bookmark.tags,
        createdAt: bookmark.addDate ?? new Date().toISOString(),
        folderId,
      });
    }
    if (batch.length === 0) continue;
    const saved = await saveLockedLinks(await Promise.all(batch.map((link) => lockNewLink(key, link))));
    if (typeof saved === "string") return { added, skipped: bookmarks.length - added, error: saved };
    added += saved;
  }
  return { added, skipped: bookmarks.length - added };
}
