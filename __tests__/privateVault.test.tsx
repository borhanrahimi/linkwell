import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PrivateVault from "@/components/PrivateVault";
import { getMyVault, getRowsToLock, saveLockedRows, setUpVault } from "@/app/actions";
import { createVault, isLocked, unlockFolderName, unlockLinkFields, unlockVault, type VaultRecord } from "@/lib/vault";

// The real locking code runs here (Web Crypto works in the test browser);
// only the server is faked.

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

vi.mock("@/app/actions", () => ({
  getMyVault: vi.fn(async () => null),
  setUpVault: vi.fn(async () => null),
  getRowsToLock: vi.fn(async () => ({ links: [], folders: [], remaining: 0 })),
  saveLockedRows: vi.fn(async () => null),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const password = "correct horse battery staple";
const linkId = "5f0c6c1e-1b1a-4c3e-9a7e-2d3b4c5d6e7f";
const folderId = "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d";
const readable = {
  links: [{ id: linkId, url: "https://example.com/secret", title: "Secret", note: null, image: null, tags: ["work"] }],
  folders: [{ id: folderId, name: "Taxes" }],
  remaining: 2,
};

function choosePassword(first: string, again = first) {
  fireEvent.click(screen.getByRole("button", { name: "Set up a private vault…" }));
  fireEvent.change(screen.getByLabelText("Vault password"), { target: { value: first } });
  fireEvent.change(screen.getByLabelText("The same password again"), { target: { value: again } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("setting up a private vault", () => {
  test("a short password, or two different ones, are refused before anything is made", async () => {
    render(<PrivateVault hasVault={false} unlocked={3} />);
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
    render(<PrivateVault hasVault={false} unlocked={2} />);
    choosePassword(password);

    const shown = await screen.findByLabelText("Your recovery key", {}, { timeout: 5000 });
    const recoveryKey = shown.textContent!;
    expect(recoveryKey).toMatch(/^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/);
    // Nothing is stored yet, and it can't go on until the key is saved.
    expect(setUpVault).not.toHaveBeenCalled();
    const turnOn = screen.getByRole("button", { name: "Turn on my vault" });
    expect((turnOn as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("checkbox", { name: /saved my recovery key/ }));
    fireEvent.click(turnOn);
    expect(await screen.findByText(/Private vault: on/, {}, { timeout: 5000 })).toBeTruthy();

    // The server got a record with nothing readable in it...
    const record = vi.mocked(setUpVault).mock.calls[0][0] as VaultRecord;
    expect(JSON.stringify(record)).not.toContain(password);
    // ...and locked rows only.
    const sent = vi.mocked(saveLockedRows).mock.calls[0][0];
    expect(JSON.stringify(sent)).not.toMatch(/example|Secret|work|Taxes/);
    expect(isLocked(sent.links[0].url)).toBe(true);

    // The recovery key on screen really opens them.
    const key = await unlockVault(record, { recoveryKey });
    const { url, title, note, image, tags } = readable.links[0];
    expect(await unlockLinkFields(key, linkId, sent.links[0])).toEqual({ url, title, note, image, tags });
    expect(await unlockFolderName(key, folderId, sent.folders[0].name)).toBe("Taxes");
    expect(refresh).toHaveBeenCalled();
  });

  test("Cancel on the recovery key saves nothing", async () => {
    render(<PrivateVault hasVault={false} unlocked={0} />);
    choosePassword(password);
    await screen.findByLabelText("Your recovery key", {}, { timeout: 5000 });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Set up a private vault…" })).toBeTruthy();
    expect(setUpVault).not.toHaveBeenCalled();
  });

  test("a server refusal is shown, and nothing is locked", async () => {
    vi.mocked(setUpVault).mockResolvedValueOnce("You already have a private vault.");
    render(<PrivateVault hasVault={false} unlocked={1} />);
    choosePassword(password);
    await screen.findByLabelText("Your recovery key", {}, { timeout: 5000 });
    fireEvent.click(screen.getByRole("checkbox", { name: /saved my recovery key/ }));
    fireEvent.click(screen.getByRole("button", { name: "Turn on my vault" }));
    expect((await screen.findByRole("alert")).textContent).toMatch("You already have a private vault.");
    expect(saveLockedRows).not.toHaveBeenCalled();
  });
});

describe("a vault that's already set up", () => {
  test("with everything locked, it just says so", () => {
    render(<PrivateVault hasVault unlocked={0} />);
    expect(screen.getByRole("status").textContent).toMatch(/locked/);
  });

  test("an interrupted lock is finished with the vault password; a wrong one is refused", async () => {
    const { record } = await createVault(password);
    vi.mocked(getMyVault).mockResolvedValue(record);
    vi.mocked(getRowsToLock)
      .mockResolvedValueOnce(readable)
      .mockResolvedValueOnce({ links: [], folders: [], remaining: 0 });
    render(<PrivateVault hasVault unlocked={2} />);
    expect(screen.getByText(/2 links and folders aren't locked yet/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Vault password"), { target: { value: "not my password at all" } });
    fireEvent.click(screen.getByRole("button", { name: "Finish locking" }));
    expect((await screen.findByRole("alert", {}, { timeout: 5000 })).textContent).toMatch("That's not your vault password.");
    expect(saveLockedRows).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Vault password"), { target: { value: password } });
    fireEvent.click(screen.getByRole("button", { name: "Finish locking" }));
    await waitFor(() => expect(saveLockedRows).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(await screen.findByText(/Private vault: on/)).toBeTruthy();
  });
});
