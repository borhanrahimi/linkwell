"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { VAULT_IDLE_MINUTES, type VaultRecord } from "@/lib/vault";
import { forgetKeys, rememberKey, rememberedKey } from "@/lib/vaultStore";

// v2.6 Private vault: the open vault key, for the whole app.
//
// It lives in memory, in this provider in the root layout, so moving between
// pages keeps it. With "Keep it open on this device" (the default), it's also
// kept in this browser (lib/vaultStore.ts), so reloading or restarting
// doesn't ask again. Without it, reloading, closing the tab, or
// VAULT_IDLE_MINUTES without a click, tap, key press or scroll locks it.
// Lock and Sign out always lock it, and forget it on this device.

type Vault = {
  /** The open vault key, or null while the vault is locked (or there's none). */
  key: CryptoKey | null;
  /** Opens the vault; with `remember`, keeps it open on this device. */
  unlock: (key: CryptoKey, remember?: { userId: string; record: VaultRecord }) => void;
  /** Opens the vault with a key kept on this device, if there is one. */
  restore: (userId: string, record: VaultRecord) => Promise<boolean>;
  lock: () => void;
};

// Without a provider (tests, the demo) the vault is simply always locked.
const VaultContext = createContext<Vault>({
  key: null,
  unlock: () => {},
  restore: async () => false,
  lock: () => {},
});

export function useVault(): Vault {
  return useContext(VaultContext);
}

// Which vault a kept key opens: its locked recovery copy never changes.
export const vaultTag = (record: VaultRecord) => record.byRecoveryKey;

const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

export default function VaultProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [kept, setKept] = useState(false);
  const lastActive = useRef(0);
  const wasOpen = useRef(false);

  // Once locked, the page's data is fetched again (still locked), so
  // unlocking later shows everything changed meanwhile.
  useEffect(() => {
    if (wasOpen.current && !key) router.refresh();
    wasOpen.current = key !== null;
  }, [key, router]);

  const unlock = useCallback((newKey: CryptoKey, remember?: { userId: string; record: VaultRecord }) => {
    lastActive.current = Date.now();
    setKey(newKey);
    setKept(Boolean(remember));
    if (remember) void rememberKey(remember.userId, vaultTag(remember.record), newKey);
  }, []);

  const restore = useCallback(async (userId: string, record: VaultRecord) => {
    const found = await rememberedKey(userId, vaultTag(record));
    if (!found) return false;
    lastActive.current = Date.now();
    setKey(found);
    setKept(true);
    return true;
  }, []);

  const lock = useCallback(() => {
    setKey(null);
    setKept(false);
    void forgetKeys();
  }, []);

  // Not kept on this device: it locks itself after a while doing nothing.
  useEffect(() => {
    if (!key || kept) return;
    const seen = () => {
      lastActive.current = Date.now();
    };
    for (const event of ACTIVITY) window.addEventListener(event, seen, { passive: true, capture: true });
    // Checked every 15 seconds rather than restarting a timer on every event.
    const timer = window.setInterval(() => {
      if (Date.now() - lastActive.current >= VAULT_IDLE_MINUTES * 60_000) setKey(null);
    }, 15_000);
    return () => {
      for (const event of ACTIVITY) window.removeEventListener(event, seen, { capture: true });
      window.clearInterval(timer);
    };
  }, [key, kept]);

  return <VaultContext.Provider value={{ key, unlock, restore, lock }}>{children}</VaultContext.Provider>;
}

/** "Lock" in the top bar: only shown while a vault is open. */
export function LockButton({ className = "btn-quiet" }: { className?: string }) {
  const { key, lock } = useVault();
  if (!key) return null;
  return (
    <button onClick={lock} className={className} title="Lock your private vault (and forget it on this device)">
      🔒 Lock
    </button>
  );
}
