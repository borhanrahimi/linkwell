import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PrivateVault from "@/components/PrivateVault";
import VaultProvider from "@/components/VaultProvider";
import { getRowsToLock, getRowsToUnlock, saveLockedRows, saveUnlockedRows, saveVaultPassword, setUpVault, turnOffVault } from "@/app/actions";
import { createVault, isLocked, lockFolderName, lockLinkFields, unlockFolderName, unlockLinkFields, unlockVault, type VaultRecord } from "@/lib/vault";

// The real locking code runs here (Web Crypto works in the test browser);
// only the server is faked.

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

vi.mock("@/app/actions", () => ({
  setUpVault: vi.fn(async () => null),
  saveVaultPassword: vi.fn(async () => null),
  getRowsToLock: vi.fn(async () => ({ links: [], folders: [], remaining: 0 })),
  saveLockedRows: vi.fn(async () => null),
  getRowsToUnlock: vi.fn(async () => ({ links: [], folders: [], remaining: 0 })),
  saveUnlockedRows: vi.fn(async () => null),
  turnOffVault: vi.fn(async () => null),
  getMyLockedData: vi.fn(),
  saveLockedLinks: vi.fn(),
  createLockedFolder: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const password = "correct horse battery staple";
const linkId = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f";
const folderId = "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d";
const link = { url: "https://example.com/secret", title: "Secret", note: null, image: null, tags: ["work"] };
const readable = { links: [{ id: linkId, ...link }], folders: [{ id: folderId, name: "Taxes" }], remaining: 2 };

function withProvider(ui: React.ReactNode) {
  return render(<VaultProvider>{ui}</VaultProvider>);
}

function choosePassword(first: string, again = first) {
  fireEvent.click(screen.getByRole("button", { name: "Set up a private vault…" }));
  fireEvent.change(screen.getByLabelText("Vault password"), { target: { value: first } });
  fireEvent.change(screen.getByLabelText("The same password again"), { target: { value: again } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("setting up a private vault", () => {
  test("a short password, or two different ones, are refused before anything is made", async () => {
    withProvider(<PrivateVault record={null} userId="u1" unlocked={3} />);
    choosePassword("short");
    expect((await screen.findByRole("alert")).textContent).toMatch(/at least 12/);
    fireEvent.change(screen.getByLabelText("Vault password"), { target: { value: password } });
    fireEvent.change(screen.getByLabelText("The same password again"), { target: { value: password + "!" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toMatch("The two passwords aren't the same.");
    expect(setUpVault).not.toHaveBeenCalled();
  });

  test("shows the recovery key, saves nothing until it's saved, then locks every link and folder", async () => {
    vi.mocked(getRowsToLock)
      .mockResolvedValueOnce(readable)
      .mockResolvedValueOnce({ links: [], folders: [], remaining: 0 });
    withProvider(<PrivateVault record={null} userId="u1" unlocked={2} />);
    choosePassword(password);

    const shown = await screen.findByLabelText("Your recovery key", {}, { timeout: 5000 });
    const recoveryKey = shown.textContent!;
    expect(recoveryKey).toMatch(/^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/);
    expect(setUpVault).not.toHaveBeenCalled();
    const turnOn = screen.getByRole("button", { name: "Turn on my vault" }) as HTMLButtonElement;
    expect(turnOn.disabled).toBe(true);

    fireEvent.click(screen.getByRole("checkbox", { name: /saved my recovery key/ }));
    fireEvent.click(turnOn);
    await waitFor(() => expect(refresh).toHaveBeenCalled(), { timeout: 5000 });

    const record = vi.mocked(setUpVault).mock.calls[0][0] as VaultRecord;
    expect(JSON.stringify(record)).not.toContain(password);
    const sent = vi.mocked(saveLockedRows).mock.calls[0][0];
    expect(JSON.stringify(sent)).not.toMatch(/example|Secret|work|Taxes/);
    expect(isLocked(sent.links[0].url)).toBe(true);

    const key = await unlockVault(record, { recoveryKey });
    const { url, title, note, image, tags } = readable.links[0];
    expect(await unlockLinkFields(key, linkId, sent.links[0])).toEqual({ url, title, note, image, tags });
    expect(await unlockFolderName(key, folderId, sent.folders[0].name)).toBe("Taxes");
  });

  test("Cancel on the recovery key saves nothing", async () => {
    withProvider(<PrivateVault record={null} userId="u1" unlocked={0} />);
    choosePassword(password);
    await screen.findByLabelText("Your recovery key", {}, { timeout: 5000 });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Set up a private vault…" })).toBeTruthy();
    expect(setUpVault).not.toHaveBeenCalled();
  });
});

describe("a vault that's on", () => {
  let record: VaultRecord;
  let recoveryKey: string;
  let vaultKey: CryptoKey;
  beforeAll(async () => {
    ({ record, recoveryKey, key: vaultKey } = await createVault(password));
  });

  async function unlockInline() {
    fireEvent.change(await screen.findByLabelText("Vault password"), { target: { value: password } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
  }

  test("with everything locked, it says so and offers its settings", () => {
    withProvider(<PrivateVault record={record} userId="u1" unlocked={0} />);
    expect(screen.getByText(/Private vault: on/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change vault password…" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Turn off private vault…" })).toBeTruthy();
  });

  test("an interrupted lock is finished once the vault is open", async () => {
    vi.mocked(getRowsToLock)
      .mockResolvedValueOnce(readable)
      .mockResolvedValueOnce({ links: [], folders: [], remaining: 0 });
    withProvider(<PrivateVault record={record} userId="u1" unlocked={2} />);
    expect(screen.getByText(/2 links and folders aren't locked yet/)).toBeTruthy();
    await unlockInline();
    fireEvent.click(await screen.findByRole("button", { name: "Finish locking" }, { timeout: 5000 }));
    await waitFor(() => expect(saveLockedRows).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Everything is locked.")).toBeTruthy();
  });

  test("the password changes with the old one; the new one opens the same vault", async () => {
    withProvider(<PrivateVault record={record} userId="u1" unlocked={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Change vault password…" }));
    fireEvent.change(screen.getByLabelText("Current vault password"), { target: { value: "not the right one at all" } });
    fireEvent.change(screen.getByLabelText("New vault password"), { target: { value: "a brand new set of words" } });
    fireEvent.change(screen.getByLabelText("The same password again"), { target: { value: "a brand new set of words" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect((await screen.findByRole("alert", {}, { timeout: 5000 })).textContent).toBe("That's not your current vault password.");

    fireEvent.change(screen.getByLabelText("Current vault password"), { target: { value: password } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(/Your vault password is changed/, {}, { timeout: 5000 })).toBeTruthy();
    const changed = vi.mocked(saveVaultPassword).mock.calls[0][0];
    expect(changed.byRecoveryKey).toBe(record.byRecoveryKey);
    await expect(unlockVault(changed, { password: "a brand new set of words" })).resolves.toBeDefined();
    await expect(unlockVault(changed, { password })).rejects.toThrow();
  });

  test("a forgotten password is replaced with the recovery key", async () => {
    withProvider(<PrivateVault record={record} userId="u1" unlocked={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Change vault password…" }));
    fireEvent.click(screen.getByRole("button", { name: "Forgot it? Use your recovery key" }));
    fireEvent.change(screen.getByLabelText("Recovery key"), { target: { value: recoveryKey } });
    fireEvent.change(screen.getByLabelText("New vault password"), { target: { value: "remembered this time" } });
    fireEvent.change(screen.getByLabelText("The same password again"), { target: { value: "remembered this time" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(/Your vault password is changed/, {}, { timeout: 5000 })).toBeTruthy();
    await expect(unlockVault(vi.mocked(saveVaultPassword).mock.calls[0][0], { password: "remembered this time" })).resolves.toBeDefined();
  });

  test("turning it off opens everything, sends it back readable, then deletes the vault", async () => {
    const locked = { id: linkId, ...(await lockLinkFields(vaultKey, linkId, link)) };
    vi.mocked(getRowsToUnlock)
      .mockResolvedValueOnce({ links: [locked], folders: [{ id: folderId, name: await lockFolderName(vaultKey, folderId, "Taxes") }], remaining: 2 })
      .mockResolvedValueOnce({ links: [], folders: [], remaining: 0 });
    withProvider(<PrivateVault record={record} userId="u1" unlocked={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Turn off private vault…" }));
    await unlockInline();
    fireEvent.click(await screen.findByRole("checkbox", { name: /stored readable again/ }, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("button", { name: "Turn off my vault" }));
    await waitFor(() => expect(turnOffVault).toHaveBeenCalled(), { timeout: 5000 });
    expect(saveUnlockedRows).toHaveBeenCalledWith({ links: [{ id: linkId, ...link }], folders: [{ id: folderId, name: "Taxes" }] });
  });
});
