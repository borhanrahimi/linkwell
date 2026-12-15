"use client";

import { useEffect, useState } from "react";
import LinkManager from "@/components/LinkManager";
import { LinkActionsProvider, type LinkActions } from "@/components/LinkActions";
import { useVault } from "@/components/VaultProvider";
import { unlockFolder, unlockLink } from "@/lib/vault";
import { makeVaultActions } from "@/lib/vaultActions";
import type { Folder, Link } from "@/types/link";

// v2.6 Private vault, step 5: the links page for an account with a vault,
// shown inside VaultGate once the vault is open.
//
// The server can't search, sort or count locked links, so it sends all of
// them (as it did before v2.5), they're unlocked here, and the page works on
// them in the browser: the same way the demo works (LinkManager without a
// summary). Changes go through makeVaultActions, which locks them first.

type Props = {
  links: Link[];
  folders: Folder[];
  trash: { links: Link[]; folders: Folder[] };
  now: Date;
  user: { name: string; image?: string | null; username?: string | null };
};

type Opened = {
  links: Link[];
  folders: Folder[];
  trash: { links: Link[]; folders: Folder[] };
  actions: LinkActions;
  // Rows that couldn't be opened (changed or damaged): left out, and counted.
  failed: number;
};

// Opens each one, leaving out (and counting) any that won't open.
async function openAll<T>(items: T[], open: (item: T) => Promise<T>): Promise<{ opened: T[]; failed: number }> {
  const results = await Promise.allSettled(items.map(open));
  const opened = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  return { opened, failed: items.length - opened.length };
}

export default function VaultApp({ links, folders, trash, now, user }: Props) {
  const { key } = useVault();
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    if (!key) return;
    let current = true;
    (async () => {
      const [live, liveFolders, trashLinks, trashFolders] = await Promise.all([
        openAll(links, (link) => unlockLink(key, link)),
        openAll(folders, (folder) => unlockFolder(key, folder)),
        openAll(trash.links, (link) => unlockLink(key, link)),
        openAll(trash.folders, (folder) => unlockFolder(key, folder)),
      ]);
      if (!current) return;
      setOpened({
        links: live.opened,
        folders: liveFolders.opened,
        trash: { links: trashLinks.opened, folders: trashFolders.opened },
        actions: makeVaultActions(key, liveFolders.opened, trashFolders.opened),
        failed: live.failed + liveFolders.failed + trashLinks.failed + trashFolders.failed,
      });
    })();
    return () => {
      current = false;
    };
    // Opened once per unlock: after that, the page keeps its own copy up to
    // date, as the demo does. Locking and unlocking again starts over.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!opened) {
    return (
      <p role="status" className="mt-16 text-center text-sm text-muted">
        Opening your vault…
      </p>
    );
  }

  return (
    <LinkActionsProvider actions={opened.actions}>
      {opened.failed > 0 && (
        <p role="alert" className="glass mt-3 rounded-2xl px-5 py-3 text-sm text-danger">
          {opened.failed === 1 ? "1 item" : `${opened.failed} items`} in your vault couldn&apos;t be opened and
          {opened.failed === 1 ? " isn't" : " aren't"} shown. They may have been damaged or changed.
        </p>
      )}
      <LinkManager
        initialLinks={opened.links}
        initialFolders={opened.folders}
        initialTrash={opened.trash}
        now={now}
        user={user}
      />
    </LinkActionsProvider>
  );
}
