"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveVaultPassword, setUpVault } from "@/app/actions";
import { UnlockForm, useOpenVault } from "@/components/VaultGate";
import { useVault } from "@/components/VaultProvider";
import { checkVaultPassword, createVault, setNewPassword, WrongSecretError, type VaultRecord } from "@/lib/vault";
import { lockEverything, unlockEverything } from "@/lib/vaultTasks";

// v2.6 Private vault, on the account page.
//
// Without a vault: setting one up.
// 1. Choose a vault password (twice), and confirm you understand it can't be reset.
// 2. See the recovery key ONCE (copy or download it), and confirm you saved it.
//    Nothing is stored before this, so closing the tab here loses nothing.
// 3. The vault is saved, then every link and folder is locked here in the
//    browser and sent back, a batch at a time.
//
// With a vault: Finish locking (if a tab closed halfway), Change vault
// password (with the old one, or the recovery key), and Turn off (everything
// is opened and saved readable again, then the vault is deleted).

type Props = {
  record: VaultRecord | null;
  userId: string;
  /** Links and folders (Trash included) that aren't locked. */
  unlocked: number;
};

export default function PrivateVault({ record, userId, unlocked }: Props) {
  return record ? (
    <VaultSettings record={record} userId={userId} unlocked={unlocked} />
  ) : (
    <SetUpVault userId={userId} />
  );
}

function ErrorMessage({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-2 text-sm text-danger">
      {error}
    </p>
  ) : null;
}

function Progress({ title, done, total }: { title: string; done: number; total: number }) {
  return (
    <div>
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      <p className="text-sm text-muted">Keep this page open until it&apos;s done.</p>
      <progress className="mt-3 w-full" max={total || 1} value={done} aria-label={title} />
      <p role="status" className="mt-1 text-sm text-muted">
        {done} of {total} done
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Setting a vault up

type Stage =
  | { name: "intro" }
  | { name: "choose" }
  | { name: "recovery"; record: VaultRecord; recoveryKey: string }
  | { name: "locking"; done: number; total: number };

function SetUpVault({ userId }: { userId: string }) {
  const router = useRouter();
  const vault = useVault();
  const [stage, setStage] = useState<Stage>({ name: "intro" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The vault key lives only in memory, never in state that could be logged.
  const key = useRef<CryptoKey | null>(null);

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
    setBusy(true);
    setError(null);
    try {
      const made = await createVault(password);
      key.current = made.key;
      setStage({ name: "recovery", record: made.record, recoveryKey: made.recoveryKey });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaved(record: VaultRecord) {
    setBusy(true);
    setError(null);
    try {
      const message = await setUpVault(record);
      if (message) throw new Error(message);
      setStage({ name: "locking", done: 0, total: 0 });
      await lockEverything(key.current!, (done, total) => setStage({ name: "locking", done, total }));
      // Open, and kept open on this device, like after unlocking.
      vault.unlock(key.current!, { userId, record });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  if (stage.name === "locking") {
    return (
      <div>
        <Progress title="Locking your links…" done={stage.done} total={stage.total} />
        <ErrorMessage error={error} />
      </div>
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
        error={<ErrorMessage error={error} />}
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
        <NewPasswordFields onChange={() => setError(null)} />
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
        <ErrorMessage error={error} />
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
        password and your recovery key, nobody can get your links back. You can turn it off again at any time.
      </p>
      <button onClick={() => setStage({ name: "choose" })} className="btn-secondary mt-3">
        Set up a private vault…
      </button>
    </div>
  );
}

function NewPasswordFields({ onChange, first = "Vault password" }: { onChange: () => void; first?: string }) {
  return (
    <>
      <label htmlFor="vault-password" className="mt-3 block text-sm text-ink">
        {first}
      </label>
      <input
        id="vault-password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        onChange={onChange}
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
        onChange={onChange}
        className="field mt-1 w-full"
      />
    </>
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

// ---------------------------------------------------------------------------
// A vault that's on

type Task = null | "password" | "off" | { name: "working"; title: string; done: number; total: number };

function VaultSettings({ record, userId, unlocked }: { record: VaultRecord; userId: string; unlocked: number }) {
  const router = useRouter();
  const vault = useVault();
  const { key, checking } = useOpenVault(record, userId);
  const [task, setTask] = useState<Task>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function runJob(title: string, job: (key: CryptoKey, progress: (d: number, t: number) => void) => Promise<void>, after: () => void) {
    if (!key) return;
    setError(null);
    setDone(null);
    setTask({ name: "working", title, done: 0, total: 0 });
    try {
      await job(key, (d, t) => setTask({ name: "working", title, done: d, total: t }));
      after();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again: it carries on where it stopped.");
    }
    setTask(null);
    router.refresh();
  }

  if (typeof task === "object" && task?.name === "working") {
    return <Progress title={task.title} done={task.done} total={task.total} />;
  }

  return (
    <div>
      <h2 className="text-sm font-medium text-ink">Private vault: on 🔒</h2>
      <p role="status" className="text-sm text-muted">
        Your links and folders are locked. Only your vault password or your recovery key can open them: not even
        Linkwell can read them.
      </p>
      {done && (
        <p role="status" className="mt-2 text-sm text-success">
          {done}
        </p>
      )}
      <ErrorMessage error={error} />

      {unlocked > 0 && (
        <div className="mt-4">
          <p className="text-sm text-ink">
            {unlocked === 1 ? "1 link or folder isn't" : `${unlocked} links and folders aren't`} locked yet.
          </p>
          {key && (
            <button
              onClick={() => runJob("Locking your links…", lockEverything, () => setDone("Everything is locked."))}
              className="btn-primary mt-2"
            >
              Finish locking
            </button>
          )}
        </div>
      )}

      {/* The account page's one unlock box: export and import link here. */}
      {!key && !checking && (
        <div className="mt-4">
          <p className="text-sm font-medium text-ink">Locked on this device</p>
          <UnlockForm record={record} userId={userId} compact />
        </div>
      )}

      {task === "password" ? (
        <ChangePassword
          record={record}
          onDone={() => {
            setTask(null);
            setDone("Your vault password is changed. Your recovery key stays the same.");
            router.refresh();
          }}
          onCancel={() => setTask(null)}
        />
      ) : task === "off" ? (
        key && (
          <TurnOff
            onConfirm={() =>
              runJob("Turning your vault off…", unlockEverything, () => {
                vault.lock();
              })
            }
            onCancel={() => setTask(null)}
          />
        )
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => setTask("password")} className="btn-secondary">
            Change vault password…
          </button>
          <button onClick={() => setTask("off")} className="btn-secondary">
            Turn off private vault…
          </button>
        </div>
      )}
      {task === "off" && !key && (
        <button onClick={() => setTask(null)} className="btn-secondary mt-3">
          Cancel
        </button>
      )}
    </div>
  );
}

function ChangePassword({ record, onDone, onCancel }: { record: VaultRecord; onDone: () => void; onCancel: () => void }) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const current = String(form.get("current") ?? "");
    const password = String(form.get("password") ?? "");
    const problem =
      checkVaultPassword(password) ??
      (password !== String(form.get("again") ?? "") ? "The two new passwords aren't the same." : null);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const changed = await setNewPassword(record, useRecovery ? { recoveryKey: current } : { password: current }, password);
      const message = await saveVaultPassword(changed);
      if (message) throw new Error(message);
      onDone();
    } catch (e) {
      setError(
        e instanceof WrongSecretError
          ? useRecovery
            ? "That recovery key doesn't open your vault."
            : "That's not your current vault password."
          : e instanceof Error
            ? e.message
            : "Something went wrong. Please try again."
      );
      setBusy(false);
    }
  }

  return (
    <form key={String(useRecovery)} onSubmit={handleSubmit} className="mt-4">
      <h3 className="text-sm font-medium text-ink">Change vault password</h3>
      <label htmlFor="vault-current" className="mt-3 block text-sm text-ink">
        {useRecovery ? "Recovery key" : "Current vault password"}
      </label>
      <input
        id="vault-current"
        name="current"
        type={useRecovery ? "text" : "password"}
        autoComplete={useRecovery ? "off" : "current-password"}
        required
        onChange={() => setError(null)}
        className={`field mt-1 w-full ${useRecovery ? "font-mono" : ""}`}
      />
      <button
        type="button"
        onClick={() => setUseRecovery(!useRecovery)}
        className="mt-1 text-sm font-medium text-accent hover:underline"
      >
        {useRecovery ? "I know my current password" : "Forgot it? Use your recovery key"}
      </button>
      <NewPasswordFields first="New vault password" onChange={() => setError(null)} />
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "Changing…" : "Change password"}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary">
          Cancel
        </button>
      </div>
      <ErrorMessage error={error} />
    </form>
  );
}

function TurnOff({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="mt-4">
      <h3 className="text-sm font-medium text-ink">Turn off private vault</h3>
      <p className="text-sm text-muted">
        Your links and folders are opened here and saved readable again, like before you had a vault. Titles and
        broken-link checks work again. Your vault password and recovery key stop working.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1" />
        <span>I understand my links will be stored readable again.</span>
      </label>
      <div className="mt-4 flex gap-2">
        <button disabled={!sure} onClick={onConfirm} className="btn-danger">
          Turn off my vault
        </button>
        <button onClick={onCancel} className="btn-secondary">
          Cancel
        </button>
      </div>
    </div>
  );
}
