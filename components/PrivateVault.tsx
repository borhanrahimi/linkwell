"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getMyVault, getRowsToLock, saveLockedRows, setUpVault } from "@/app/actions";
import { useVault } from "@/components/VaultProvider";
import {
  checkVaultPassword,
  createVault,
  lockFolderName,
  lockLinkFields,
  unlockVault,
  WrongSecretError,
  type VaultRecord,
} from "@/lib/vault";

// v2.6 Private vault, step 3: setting one up on the account page.
//
// 1. Choose a vault password (twice), and confirm you understand it can't be reset.
// 2. See the recovery key ONCE (copy or download it), and confirm you saved it.
//    Nothing is stored before this, so closing the tab here loses nothing.
// 3. The vault is saved, then every link and folder is locked here in the
//    browser and sent back, a batch at a time. If the tab closes halfway, the
//    page offers "Finish locking" and carries on where it stopped.

type Props = {
  hasVault: boolean;
  /** Links and folders (Trash included) that aren't locked yet. */
  unlocked: number;
};

type Stage =
  | { name: "intro" }
  | { name: "choose" }
  | { name: "recovery"; record: VaultRecord; recoveryKey: string }
  | { name: "locking"; done: number; total: number }
  | { name: "finished" };

export default function PrivateVault({ hasVault, unlocked }: Props) {
  const router = useRouter();
  const vault = useVault();
  const [stage, setStage] = useState<Stage>({ name: "intro" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The vault key lives only in memory, never in state that could be logged.
  const key = useRef<CryptoKey | null>(null);

  // Locks everything that's still readable, a batch at a time.
  async function lockEverything(vaultKey: CryptoKey) {
    let done = 0;
    let total = 0;
    setStage({ name: "locking", done, total });
    // Each round locks at least one row, so this ends; the cap is a safety net.
    for (let round = 0; round < 1000; round++) {
      const batch = await getRowsToLock();
      if (typeof batch === "string") throw new Error(batch);
      if (round === 0) total = batch.remaining;
      if (batch.links.length === 0 && batch.folders.length === 0) break;

      const links = await Promise.all(
        batch.links.map(async ({ id, ...fields }) => ({ id, ...(await lockLinkFields(vaultKey, id, fields)) }))
      );
      const folders = await Promise.all(
        batch.folders.map(async ({ id, name }) => ({ id, name: await lockFolderName(vaultKey, id, name) }))
      );
      const message = await saveLockedRows({ links, folders });
      if (message) throw new Error(message);
      done += links.length + folders.length;
      setStage({ name: "locking", done: Math.min(done, total), total });
    }
    setStage({ name: "finished" });
    // Just set up or finished with the password: no need to type it again.
    vault.unlock(vaultKey);
    router.refresh();
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // ---- 1. Choose a password ----
  async function handleChoose(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    const problem =
      checkVaultPassword(password) ??
      (password !== String(form.get("again") ?? "") ? "The two passwords aren't the same." : null);
    if (problem) {
      setError(problem);
      return;
    }
    await run(async () => {
      const vault = await createVault(password);
      key.current = vault.key;
      setStage({ name: "recovery", record: vault.record, recoveryKey: vault.recoveryKey });
    });
  }

  // ---- 2. Save the recovery key, then 3. lock everything ----
  async function handleSaved(record: VaultRecord) {
    await run(async () => {
      const message = await setUpVault(record);
      if (message) throw new Error(message);
      await lockEverything(key.current!);
    });
  }

  // ---- Finishing an interrupted lock ----
  async function handleResume(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    await run(async () => {
      const record = await getMyVault();
      if (!record) throw new Error("Your vault couldn't be found. Please reload the page.");
      try {
        key.current = await unlockVault(record, { password });
      } catch (problem) {
        throw problem instanceof WrongSecretError ? new Error("That's not your vault password.") : problem;
      }
      await lockEverything(key.current);
    });
  }

  const errorMessage = error && (
    <p role="alert" className="mt-2 text-sm text-danger">
      {error}
    </p>
  );

  if (stage.name === "locking") {
    return (
      <div>
        <h2 className="text-sm font-medium text-ink">Locking your links…</h2>
        <p className="text-sm text-muted">Keep this page open until it&apos;s done.</p>
        <progress
          className="mt-3 w-full"
          max={stage.total || 1}
          value={stage.done}
          aria-label="Links and folders locked"
        />
        <p role="status" className="mt-1 text-sm text-muted">
          {stage.done} of {stage.total} locked
        </p>
        {errorMessage}
      </div>
    );
  }

  if (stage.name === "finished" || (hasVault && unlocked === 0)) {
    return (
      <div>
        <h2 className="text-sm font-medium text-ink">Private vault: on 🔒</h2>
        <p role="status" className="text-sm text-muted">
          Your links and folders are locked. Only your vault password or your recovery key can open them: not even
          Linkwell can read them.
        </p>
      </div>
    );
  }

  if (hasVault) {
    return (
      <form onSubmit={handleResume}>
        <h2 className="text-sm font-medium text-ink">Private vault: almost done</h2>
        <p className="text-sm text-muted">
          {unlocked === 1 ? "1 link or folder isn't" : `${unlocked} links and folders aren't`} locked yet. Enter your
          vault password to finish.
        </p>
        <label htmlFor="vault-resume" className="sr-only">
          Vault password
        </label>
        <div className="mt-3 flex gap-2">
          <input
            id="vault-resume"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="field min-w-0 flex-1"
          />
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? "Opening…" : "Finish locking"}
          </button>
        </div>
        {errorMessage}
      </form>
    );
  }

  if (stage.name === "recovery") {
    return (
      <RecoveryKey
        recoveryKey={stage.recoveryKey}
        busy={busy}
        onSaved={() => handleSaved(stage.record)}
        onCancel={() => {
          key.current = null;
          setStage({ name: "intro" });
        }}
        error={errorMessage}
      />
    );
  }

  if (stage.name === "choose") {
    return (
      <form onSubmit={handleChoose}>
        <h2 className="text-sm font-medium text-ink">Choose a vault password</h2>
        <p className="text-sm text-muted">
          At least 12 characters. A few random words are easy to remember and hard to guess. Use a password you
          don&apos;t use anywhere else.
        </p>
        <label htmlFor="vault-password" className="mt-3 block text-sm text-ink">
          Vault password
        </label>
        <input
          id="vault-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          onChange={() => setError(null)}
          className="field mt-1 w-full"
        />
        <label htmlFor="vault-again" className="mt-3 block text-sm text-ink">
          The same password again
        </label>
        <input
          id="vault-again"
          name="again"
          type="password"
          autoComplete="new-password"
          required
          onChange={() => setError(null)}
          className="field mt-1 w-full"
        />
        <label className="mt-3 flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" required className="mt-1" />
          <span>
            I understand that nobody can reset this password. If I lose both it and my recovery key, my links are
            gone for good.
          </span>
        </label>
        <div className="mt-4 flex gap-2">
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? "Making your vault…" : "Continue"}
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setStage({ name: "intro" });
            }}
            className="btn-secondary"
          >
            Cancel
          </button>
        </div>
        {errorMessage}
      </form>
    );
  }

  return (
    <div>
      <h2 className="text-sm font-medium text-ink">Private vault</h2>
      <p className="text-sm text-muted">
        Lock your links and folders with a password only you know. They&apos;re locked here in your browser before
        they&apos;re sent, so the server, backups and even Linkwell only ever see scrambled text.
      </p>
      <p className="mt-2 text-sm text-muted">
        The trade-off: Linkwell can&apos;t fetch titles or check for broken links for you, and if you lose both your
        password and your recovery key, nobody can get your links back.
      </p>
      <button onClick={() => setStage({ name: "choose" })} className="btn-secondary mt-3">
        Set up a private vault…
      </button>
    </div>
  );
}

function RecoveryKey({
  recoveryKey,
  busy,
  onSaved,
  onCancel,
  error,
}: {
  recoveryKey: string;
  busy: boolean;
  onSaved: () => void;
  onCancel: () => void;
  error: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  function download() {
    const text = [
      "Linkwell recovery key",
      "",
      recoveryKey,
      "",
      "If you forget your vault password, this key is the only way to open your links.",
      "Keep it somewhere safe and private, like a password manager or on paper.",
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "linkwell-recovery-key.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <h2 className="text-sm font-medium text-ink">Save your recovery key</h2>
      <p className="text-sm text-muted">
        If you ever forget your vault password, this key is the only way back in. It&apos;s shown only now. Keep it
        somewhere safe and private, like a password manager or on paper.
      </p>
      <p
        aria-label="Your recovery key"
        className="mt-3 rounded-xl border border-line p-3 text-center font-mono text-sm break-all text-ink select-all"
      >
        {recoveryKey}
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(recoveryKey);
            setCopied(true);
          }}
          className="btn-secondary"
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" onClick={download} className="btn-secondary">
          Download
        </button>
      </div>
      <label className="mt-4 flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-1" />
        <span>I&apos;ve saved my recovery key somewhere safe.</span>
      </label>
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={!saved || busy} onClick={onSaved} className="btn-primary">
          {busy ? "Saving…" : "Turn on my vault"}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">
          Cancel
        </button>
      </div>
      {error}
    </div>
  );
}
