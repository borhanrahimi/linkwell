import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Header from "@/components/Header";
import SignOutButton from "@/components/SignOutButton";
import VaultGate from "@/components/VaultGate";
import VaultProvider from "@/components/VaultProvider";
import { createVault, VAULT_IDLE_MINUTES, type VaultRecord } from "@/lib/vault";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: vi.fn(async () => {}) } }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const password = "correct horse battery staple";
let record: VaultRecord;
let recoveryKey: string;
beforeAll(async () => {
  ({ record, recoveryKey } = await createVault(password));
});

function app(vault: VaultRecord | null) {
  return render(
    <VaultProvider>
      <VaultGate record={vault} userId="u1" header={<p>the top bar</p>}>
        <Header user={{ name: "Sam" }} />
        <p>your links</p>
      </VaultGate>
    </VaultProvider>
  );
}

async function enter(label: string, value: string) {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
}

describe("the unlock screen", () => {
  test("without a vault, the app shows as always", () => {
    app(null);
    expect(screen.getByText("your links")).toBeTruthy();
    expect(screen.queryByText("Your vault is locked")).toBeNull();
    // No Lock button without an open vault.
    expect(screen.queryByRole("button", { name: /Lock/ })).toBeNull();
  });

  test("with a vault, the app waits for the password; a wrong one is refused", async () => {
    app(record);
    expect(await screen.findByText("Your vault is locked")).toBeTruthy();
    expect(screen.getByText("the top bar")).toBeTruthy();
    expect(screen.queryByText("your links")).toBeNull();

    await enter("Vault password", "not my password at all");
    expect((await screen.findByRole("alert", {}, { timeout: 5000 })).textContent).toBe("That's not your vault password.");
    expect(screen.queryByText("your links")).toBeNull();

    await enter("Vault password", password);
    expect(await screen.findByText("your links", {}, { timeout: 5000 })).toBeTruthy();
  });

  test("the recovery key opens it too, however it's typed", async () => {
    app(record);
    fireEvent.click(await screen.findByRole("button", { name: "Forgot it? Use your recovery key" }));
    await enter("Recovery key", "AAAA-BBBB");
    expect((await screen.findByRole("alert")).textContent).toBe("That recovery key doesn't open your vault.");
    await enter("Recovery key", recoveryKey.toLowerCase().replace(/-/g, " "));
    expect(await screen.findByText("your links", {}, { timeout: 5000 })).toBeTruthy();
  });

  test("Lock in the top bar locks it again", async () => {
    app(record);
    await enter("Vault password", password);
    await screen.findByText("your links", {}, { timeout: 5000 });
    fireEvent.click(screen.getByRole("button", { name: /Lock/ }));
    expect(await screen.findByText("Your vault is locked")).toBeTruthy();
    expect(screen.queryByText("your links")).toBeNull();
  });

  test("Sign out locks it before signing out", async () => {
    render(
      <VaultProvider>
        <VaultGate record={record} userId="u1">
          <SignOutButton />
          <p>your links</p>
        </VaultGate>
      </VaultProvider>
    );
    await enter("Vault password", password);
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }, { timeout: 5000 }));
    expect(await screen.findByText("Your vault is locked")).toBeTruthy();
  });

  test(`it locks itself after ${VAULT_IDLE_MINUTES} minutes without a click or key press`, async () => {
    // A pretend clock (only intervals and the date, so unlocking still runs).
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    app(record);
    // Not kept on this device: only then does it lock itself.
    fireEvent.click(await screen.findByRole("checkbox", { name: /Keep it open on this device/ }));
    await enter("Vault password", password);
    await screen.findByText("your links", {}, { timeout: 5000 });

    // Busy for a while: a key press every 10 minutes keeps it open.
    for (let i = 0; i < 3; i++) {
      act(() => vi.advanceTimersByTime(10 * 60_000));
      fireEvent.keyDown(window, { key: "j" });
    }
    expect(screen.getByText("your links")).toBeTruthy();

    // Then nothing for the whole idle time: locked.
    act(() => vi.advanceTimersByTime(VAULT_IDLE_MINUTES * 60_000 + 15_000));
    expect(screen.getByText("Your vault is locked")).toBeTruthy();
  });

  test("kept open on this device (the default), it doesn't lock itself after a while", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    app(record);
    await enter("Vault password", password);
    await screen.findByText("your links", {}, { timeout: 5000 });
    act(() => vi.advanceTimersByTime(3 * VAULT_IDLE_MINUTES * 60_000));
    expect(screen.getByText("your links")).toBeTruthy();
  });
});
