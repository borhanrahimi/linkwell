"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useVault } from "@/components/VaultProvider";
import { unlockVault, type VaultRecord } from "@/lib/vault";

// v2.6 Private vault: what a vault user sees while the vault is locked.
// Without a vault (`record` is null) it shows the page as always.
// The record holds only locked copies of the vault key, so it's safe to send
// to its owner's browser; opening it happens here, never on the server.

/**
 * The open vault key: from memory, or kept on this device (checked once).
 * `checking` is true while looking for a kept one.
 */
export function useOpenVault(record: VaultRecord | null, userId: string) {
  const { key, restore } = useVault();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!record || key || checked) return;
    let current = true;
    restore(userId, record).finally(() => {
      if (current) setChecked(true);
    });
    return () => {
      current = false;
    };
  }, [record, key, checked, restore, userId]);
  return { key, checking: Boolean(record) && !key && !checked };
}

type Props = {
  record: VaultRecord | null;
  userId: string;
  /** Shown above the unlock box, so you can still get to your account or sign out. */
  header?: ReactNode;
  children: ReactNode;
};

export default function VaultGate({ record, userId, header, children }: Props) {
  const { key, checking } = useOpenVault(record, userId);
  if (!record || key) return children;
  return (
    <>
      {header}
      {checking ? (
        <p role="status" className="mt-16 text-center text-sm text-muted">
          Opening your vault…
        </p>
      ) : (
        <section aria-labelledby="unlock-heading" className="glass mx-auto mt-16 max-w-md rounded-2xl p-6 text-center">
          <p aria-hidden="true" className="text-4xl">
            🔒
          </p>
          <h1 id="unlock-heading" className="mt-2 text-xl font-semibold text-ink">
            Your vault is locked
          </h1>
          <UnlockForm record={record} userId={userId} />
        </section>
      )}
    </>
  );
}

/**
 * On the account page, the one place to unlock (under "Private vault"), for
 * the sections that need the vault open: one password box, not three.
 */
export function VaultLink() {
  return (
    <a href="#private-vault" className="font-medium text-accent hover:underline">
      unlock it under Private vault
    </a>
  );
}

/** The vault password (or recovery key) box; `compact` for inside another page. */
export function UnlockForm({ record, userId, compact = false }: { record: VaultRecord; userId: string; compact?: boolean }) {
  const { unlock } = useVault();
  const [useRecovery, setUseRecovery] = useState(false);
  const [keep, setKeep] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const secret = String(new FormData(e.currentTarget).get("secret") ?? "");
    setBusy(true);
    setError(null);
    try {
      const key = await unlockVault(record, useRecovery ? { recoveryKey: secret } : { password: secret });
      unlock(key, keep ? { userId, record } : undefined);
    } catch {
      setError(useRecovery ? "That recovery key doesn't open your vault." : "That's not your vault password.");
      setBusy(false);
    }
  }

  const label = useRecovery ? "Recovery key" : "Vault password";

  return (
    <div className={compact ? "mt-3" : ""}>
      <p className="mt-1 text-sm text-muted">
        {useRecovery
          ? "Enter the recovery key you saved when you set up your vault."
          : "Enter your vault password to open your links."}
      </p>
      {/* A new form for each kind, so switching clears what was typed. */}
      <form key={label} onSubmit={handleSubmit} className="mt-4 text-left">
        <label htmlFor={`vault-secret${compact ? "-inline" : ""}`} className="text-sm font-medium text-ink">
          {label}
        </label>
        <input
          id={`vault-secret${compact ? "-inline" : ""}`}
          name="secret"
          type={useRecovery ? "text" : "password"}
          autoComplete={useRecovery ? "off" : "current-password"}
          autoCapitalize={useRecovery ? "characters" : "none"}
          spellCheck={false}
          required
          autoFocus={!compact}
          onChange={() => setError(null)}
          className={`field mt-1 w-full ${useRecovery ? "font-mono" : ""}`}
        />
        <label className="mt-3 flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-1" />
          <span>
            Keep it open on this device
            <span className="block text-muted">
              Untick on a shared or public computer: it then locks when you close the tab, or after a while doing
              nothing.
            </span>
          </span>
        </label>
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
    </div>
  );
}
