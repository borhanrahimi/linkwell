"use client";

import { useRouter } from "next/navigation";
import { useVault } from "@/components/VaultProvider";
import { authClient } from "@/lib/auth-client";

export default function SignOutButton({ className = "btn-quiet" }: { className?: string }) {
  const router = useRouter();
  const { lock } = useVault();

  return (
    <button
      onClick={async () => {
        // The open vault (v2.6) is forgotten first, whatever happens next.
        lock();
        await authClient.signOut();
        // Re-render the Server Component page, which now finds no session.
        router.refresh();
      }}
      className={className}
    >
      Sign out
    </button>
  );
}
