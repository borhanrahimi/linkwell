"use client";

import { useState, type ReactNode } from "react";
import { useVault } from "@/components/VaultProvider";
import { unlockVault, type VaultRecord } from "@/lib/vault";

// v2.6 Private vault, step 4: what a vault user sees while the vault is
// locked. Without a vault (`record` is null) it shows the page as always.
// The record holds only locked copies of the vault key, so it's safe to send
// to its owner's browser; opening it happens here, never on the server.

type Props = {
  record: VaultRecord | null;
  /** Shown above the unlock box, so you can still get to your account or sign out. */
  header?: ReactNode;
  children: ReactNode;
};

export default function VaultGate({ record, header, children }: Props) {
  const { key } = useVault();
  if (!record || key) return children;
  return (
    <>
      {header}
      <UnlockScreen record={record} />
    </>
  );
}

function UnlockScreen({ record }: { record: VaultRecord }) {
  const { unlock } = useVault();
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const secret = String(new FormData(e.currentTarget).get("secret") ?? "");
    setBusy(true);
    setError(null);
    try {
      unlock(await unlockVault(record, useRecovery ? { recoveryKey: secret } : { password: secret }));
    } catch {
      setError(useRecovery ? "That recovery key doesn't open your vault." : "That's not your vault password.");
      setBusy(false);
    }
  }

  const label = useRecovery ? "Recovery key" : "Vault password";

  return (
    <section aria-labelledby="unlock-heading" className="glass mx-auto mt-16 max-w-md rounded-2xl p-6 text-center">
      <p aria-hidden="true" className="text-4xl">
        🔒
      </p>
      <h1 id="unlock-heading" className="mt-2 text-xl font-semibold text-ink">
        Your vault is locked
      </h1>
      <p className="mt-1 text-sm text-muted">
        {useRecovery
          ? "Enter the recovery key you saved when you set up your vault."
          : "Enter your vault password to open your links. It stays open until you close this tab, lock it, or leave it alone for a while."}
      </p>
      {/* A new form for each kind, so switching clears what was typed. */}
      <form key={label} onSubmit={handleSubmit} className="mt-4 text-left">
        <label htmlFor="vault-secret" className="text-sm font-medium text-ink">
          {label}
        </label>
        <input
          id="vault-secret"
          name="secret"
          type={useRecovery ? "text" : "password"}
          autoComplete={useRecovery ? "off" : "current-password"}
          autoCapitalize={useRecovery ? "characters" : "none"}
          spellCheck={false}
          required
          autoFocus
          onChange={() => setError(null)}
          className={`field mt-1 w-full ${useRecovery ? "font-mono" : ""}`}
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
          {busy ? "Unlocking…" : "Unlock"}
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          setUseRecovery(!useRecovery);
          setError(null);
        }}
        className="mt-3 text-sm font-medium text-accent hover:underline"
      >
        {useRecovery ? "Use my vault password instead" : "Forgot it? Use your recovery key"}
      </button>
    </section>
  );
}
