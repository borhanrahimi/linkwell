"use client";

import { useState } from "react";
import { useOpenVault, VaultLink } from "@/components/VaultGate";
import { toBookmarksHtml } from "@/lib/bookmarks";
import type { VaultRecord } from "@/lib/vault";
import { loadEverything } from "@/lib/vaultTasks";

// v2.6 Private vault: "Download bookmarks file" when the links are locked.
// The server can only send scrambled text, so the file is made here in the
// browser, from the opened links, with the same code the server uses.
export default function VaultExport({ record, userId }: { record: VaultRecord; userId: string }) {
  const { key, checking } = useOpenVault(record, userId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (!key) return;
    setBusy(true);
    setError(null);
    try {
      const { links, folders } = await loadEverything(key);
      const url = URL.createObjectURL(new Blob([toBookmarksHtml(links, folders)], { type: "text/html" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `linkwell-bookmarks-${new Date().toISOString().slice(0, 10)}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) return null;
  if (!key) {
    return (
      <div className="mt-3">
        <p className="text-sm text-muted">
          Your vault is locked: <VaultLink /> to download your links.
        </p>
      </div>
    );
  }
  return (
    <>
      <button onClick={download} disabled={busy} className="btn-secondary mt-3">
        {busy ? "Making the file…" : "Download bookmarks file"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </>
  );
}
