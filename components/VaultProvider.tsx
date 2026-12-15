"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { VAULT_IDLE_MINUTES } from "@/lib/vault";

// v2.6 Private vault, step 4: the open vault key, for the whole app.
//
// It lives only in memory, in this provider in the root layout, so moving
// between pages keeps it, and reloading, closing the tab or signing out
// drops it: the vault is locked again. It also locks itself after
// VAULT_IDLE_MINUTES without a click, tap, key press or scroll.

type Vault = {
  /** The open vault key, or null while the vault is locked (or there's none). */
  key: CryptoKey | null;
  unlock: (key: CryptoKey) => void;
  lock: () => void;
};

// Without a provider (tests, the demo) the vault is simply always locked.
const VaultContext = createContext<Vault>({ key: null, unlock: () => {}, lock: () => {} });

export function useVault(): Vault {
  return useContext(VaultContext);
}

const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

export default function VaultProvider({ children }: { children: ReactNode }) {
  const [key, setKey] = useState<CryptoKey | null>(null);
  const lastActive = useRef(0);

  const unlock = useCallback((newKey: CryptoKey) => {
    lastActive.current = Date.now();
    setKey(newKey);
  }, []);
  const lock = useCallback(() => setKey(null), []);

  useEffect(() => {
    if (!key) return;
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
  }, [key]);

  return <VaultContext.Provider value={{ key, unlock, lock }}>{children}</VaultContext.Provider>;
}

/** "Lock" in the top bar: only shown while a vault is open. */
export function LockButton({ className = "btn-quiet" }: { className?: string }) {
  const { key, lock } = useVault();
  if (!key) return null;
  return (
    <button onClick={lock} className={className} title="Lock your private vault">
      🔒 Lock
    </button>
  );
}
