import {
  createLockedFolder,
  renameLockedFolder,
  saveLockedDetails,
  saveLockedLink,
  saveLockedLinks,
} from "@/app/actions";
import { SERVER_ACTIONS, type LinkActions } from "@/components/LinkActions";
import { childFolders, folderAndInside, freeFolderName, nameTakenIn, renamesMovingUp } from "@/lib/folders";
import { MAX_FOLDERS, TOO_MANY_FOLDERS } from "@/lib/limits";
import { cleanDetails, cleanFolderName, cleanNewLink, IN_TRASH, normalizeUrl } from "@/lib/links";
import { lockDetails, lockFolderName, lockNewLink } from "@/lib/vault";
import type { Folder, Link } from "@/types/link";

// v2.6 Private vault, step 5: the links page's actions for an account with an
// open vault. Anything with words in it (an address, a title, a note, tags, a
// folder name) is checked and locked here in the browser, then stored with
// the saveLocked… / …LockedFolder actions. Everything else (moving, reading,
// the Trash, colours) goes to the usual server actions, which never needed
// to read anything.
//
// The server can't compare locked folder names, so this keeps its own copy of
// the folders (like the demo's actions, lib/demo.ts) to refuse a name that's
// taken, and to rename folders that move up a level next to one with the same
// name.

export const VAULT_CHECKS_OFF =
  "Broken-link checks are off while your private vault is on: Linkwell can't read your links to check them.";

type Place = { id: string; name: string; parentId?: string };

// `known`: the opened links and Trash, for pages that don't check for a link
// saved twice themselves (the share page). The links page checks on its own.
export function makeVaultActions(
  key: CryptoKey,
  folders: Folder[],
  trashedFolders: Folder[],
  known?: { links: Link[]; trash: Link[] }
): LinkActions {
  const live = new Map<string, Place>(folders.map(({ id, name, parentId }) => [id, { id, name, parentId }]));
  const trashed = new Map<string, Place>(trashedFolders.map(({ id, name, parentId }) => [id, { id, name, parentId }]));
  // Folders that moved up a level when the folder they were in was deleted.
  const movedOut = new Map<string, string>(
    folders.filter((f) => f.cameFromFolderId).map((f) => [f.id, f.cameFromFolderId!])
  );
  const list = () => [...live.values()];
  const taken = (name: string, parentId: string | null, exceptId?: string) => {
    const parent = parentId ? live.get(parentId) : undefined;
    return nameTakenIn(list(), name, parentId, exceptId)
      ? parent
        ? `There's already a folder called "${name}" in ${parent.name}.`
        : `You already have a folder called "${name}".`
      : null;
  };
  // Saves a new name for a folder (locked), here and on the server.
  async function rename(id: string, name: string) {
    const folder = live.get(id);
    if (folder) folder.name = name;
    return renameLockedFolder(id, await lockFolderName(key, id, name));
  }

  return {
    ...SERVER_ACTIONS,

    async saveLink(input: Link) {
      const link = cleanNewLink(input);
      if (typeof link === "string") return link;
      if (known) {
        const address = normalizeUrl(link.url);
        if (known.links.some((saved) => normalizeUrl(saved.url) === address)) return "You already saved this link!";
        if (known.trash.some((trashed) => normalizeUrl(trashed.url) === address)) return IN_TRASH;
      }
      // No title typed: the server can't read the page for one, so the card
      // shows the site's name (as for any link without a title).
      const saved: Link = { ...link, folderId: input.folderId };
      const problem = await saveLockedLink(await lockNewLink(key, saved));
      if (!problem) known?.links.push(saved);
      return problem ?? saved;
    },

    // The server can't find a locked address in the Trash; with `known`, this can.
    async restoreLinkByUrl(url: string) {
      const address = normalizeUrl(url.trim());
      const trashed = known?.trash.find((link) => normalizeUrl(link.url) === address);
      if (!trashed) return "That link isn't in your Trash any more.";
      const restored = await SERVER_ACTIONS.restoreLinks([trashed.id]);
      return typeof restored === "string" ? restored : trashed;
    },

    async saveLinkDetails(id, input) {
      const details = cleanDetails(input);
      const problem = await saveLockedDetails(id, await lockDetails(key, id, details));
      if (problem) throw new Error(problem);
      return details;
    },

    // The old "links saved in this browser" import, locked like any new link.
    async importLinks(oldLinks: Link[]) {
      const imported = oldLinks
        .map((old) => cleanNewLink({ ...old, id: "" }))
        .filter((link): link is Link => typeof link !== "string");
      if (imported.length === 0) return [];
      const saved = await saveLockedLinks(await Promise.all(imported.map((link) => lockNewLink(key, link))));
      return typeof saved === "string" ? [] : imported.slice(0, saved);
    },

    async checkAllLinks() {
      return VAULT_CHECKS_OFF;
    },

    async createFolder(name: string, parentId: string | null = null) {
      const cleaned = cleanFolderName(name);
      if ("error" in cleaned) return cleaned.error;
      if (live.size >= MAX_FOLDERS) return TOO_MANY_FOLDERS;
      if (parentId !== null && !live.has(parentId)) return "That folder doesn't exist any more.";
      const problem = taken(cleaned.name, parentId);
      if (problem) return problem;
      const id = crypto.randomUUID();
      const result = await createLockedFolder(id, await lockFolderName(key, id, cleaned.name), parentId);
      if (typeof result === "string") return result;
      live.set(id, { id, name: cleaned.name, parentId: parentId ?? undefined });
      const folder: Folder = { ...result, name: cleaned.name };
      delete folder.locked;
      return folder;
    },

    async renameFolder(id: string, name: string) {
      const cleaned = cleanFolderName(name);
      if ("error" in cleaned) return cleaned.error;
      const problem = taken(cleaned.name, live.get(id)?.parentId ?? null, id);
      if (problem) return problem;
      return rename(id, cleaned.name);
    },

    async moveFolder(id: string, parentId: string | null, index?: number) {
      const folder = live.get(id);
      if (!folder || (parentId !== null && !live.has(parentId))) return "That folder doesn't exist any more.";
      if (parentId !== null && folderAndInside(list(), id).has(parentId)) return "A folder can't go inside itself.";
      const problem = taken(folder.name, parentId, id);
      if (problem) return problem;
      const result = await SERVER_ACTIONS.moveFolder(id, parentId, index);
      if (result === null) {
        folder.parentId = parentId ?? undefined;
        movedOut.delete(id);
      }
      return result;
    },

    async deleteFolder(id: string) {
      const folder = live.get(id);
      // The folders inside move up a level; any whose name is taken there
      // gets a free one ("Recipes (2)"), as the page shows.
      const renames = folder ? renamesMovingUp(list(), id) : [];
      await SERVER_ACTIONS.deleteFolder(id);
      if (!folder) return;
      for (const child of childFolders(list(), id)) {
        child.parentId = folder.parentId;
        movedOut.set(child.id, id);
      }
      live.delete(id);
      trashed.set(id, folder);
      await Promise.all(renames.map(({ id: childId, name }) => rename(childId, name)));
    },

    async restoreFolder(id: string) {
      const result = await SERVER_ACTIONS.restoreFolder(id);
      if (typeof result === "string") return result;
      const plain = trashed.get(id)?.name ?? "";
      const movedTo = trashed.get(id)?.parentId;
      trashed.delete(id);
      // What moved up when it was deleted (and is still there) goes back in.
      for (const other of live.values()) {
        if (other.parentId === movedTo && movedOut.get(other.id) === id) {
          other.parentId = id;
          movedOut.delete(other.id);
        }
      }
      // The server can't see that the name is taken next to it now; here we can.
      const parentId = result.parentId ?? null;
      const name = freeFolderName(plain, childFolders(list(), parentId).map((f) => f.name));
      live.set(id, { id, name, parentId: parentId ?? undefined });
      if (name !== plain) await rename(id, name);
      const folder: Folder = { ...result, name };
      delete folder.locked;
      return folder;
    },
  };
}
