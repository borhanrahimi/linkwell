"use client";

import { useEffect, useState } from "react";
import { LinkActionsProvider, type LinkActions } from "@/components/LinkActions";
import ShareForm from "@/components/ShareForm";
import { UnlockForm, useOpenVault } from "@/components/VaultGate";
import { unlockFolder, unlockLink, type VaultRecord } from "@/lib/vault";
import { makeVaultActions } from "@/lib/vaultActions";
import type { Folder, Link } from "@/types/link";

// v2.6 Private vault: the share page (bookmarklet, extension, phone) for an
// account with a vault. Once the vault is open, the folders are opened for
// the folder menu, and the link is locked before it's saved. The opened links
// and Trash let it spot a link saved twice, which the server can't.

type Props = {
  record: VaultRecord;
  userId: string;
  url: string;
  title: string;
  links: Link[];
  folders: Folder[];
  trash: { links: Link[]; folders: Folder[] };
};

export default function VaultShare({ record, userId, url, title, links, folders, trash }: Props) {
  const { key, checking } = useOpenVault(record, userId);
  const [opened, setOpened] = useState<{ folders: Folder[]; actions: LinkActions } | null>(null);

  useEffect(() => {
    if (!key) return;
    let current = true;
    (async () => {
      const open = <T,>(items: T[], one: (item: T) => Promise<T>) =>
        Promise.all(items.map((item) => one(item).catch(() => null))).then((all) => all.filter((item): item is Awaited<T> => item !== null) as T[]);
      const [liveLinks, liveFolders, trashLinks, trashFolders] = await Promise.all([
        open(links, (link) => unlockLink(key, link)),
        open(folders, (folder) => unlockFolder(key, folder)),
        open(trash.links, (link) => unlockLink(key, link)),
        open(trash.folders, (folder) => unlockFolder(key, folder)),
      ]);
      if (!current) return;
      setOpened({
        folders: liveFolders,
        actions: makeVaultActions(key, liveFolders, trashFolders, { links: liveLinks, trash: trashLinks }),
      });
    })();
    return () => {
      current = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (checking || (key && !opened)) {
    return (
      <p role="status" className="mt-4 text-sm text-muted">
        Opening your vault…
      </p>
    );
  }
  if (!key || !opened) {
    return (
      <div className="text-left">
        <p className="mt-2 text-center text-sm text-muted">Your private vault is locked.</p>
        <UnlockForm record={record} userId={userId} compact />
      </div>
    );
  }
  return (
    <LinkActionsProvider actions={opened.actions}>
      <ShareForm url={url} title={title} initialFolders={opened.folders} />
    </LinkActionsProvider>
  );
}
