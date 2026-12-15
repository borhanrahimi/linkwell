import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { folders, links, vaults } from "../db/schema";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// v2.6 Private vault, step 3: setting one up on the account page locks every
// link and folder in the browser. The proof is in the database itself:
// afterwards, nothing readable is left there.

const db = drizzle(process.env.E2E_DATABASE_URL!);
const password = "correct horse battery staple";

// Sets up a vault on the account page and waits until everything is locked.
async function setUpVault(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Set up a private vault…" }).click();
  await page.getByLabel("Vault password").fill(password);
  await page.getByLabel("The same password again").fill(password);
  await page.getByRole("checkbox", { name: /nobody can reset this password/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  const recoveryKey = (await page.getByLabel("Your recovery key").textContent())!;
  await page.getByRole("checkbox", { name: /saved my recovery key/ }).check();
  await page.getByRole("button", { name: "Turn on my vault" }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible({ timeout: 30_000 });
  return recoveryKey;
}

test("setting up a private vault locks every link and folder, Trash included", async ({ page, signIn }) => {
  test.setTimeout(60_000);
  const userId = await signIn();
  const [folder] = await db.insert(folders).values({ userId, name: "Secret plans" }).returning({ id: folders.id });
  await db.insert(links).values([
    { userId, url: "https://example.com/very-private", title: "Very private", tags: ["hidden"], note: "Nobody may read this", folderId: folder.id },
    { userId, url: "https://example.com/in-the-trash", title: "Thrown away", deletedAt: new Date() },
  ]);

  await page.goto("/account");
  await page.getByRole("button", { name: "Set up a private vault…" }).click();
  await page.getByLabel("Vault password").fill(password);
  await page.getByLabel("The same password again").fill(password);
  await page.getByRole("checkbox", { name: /nobody can reset this password/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();

  const recoveryKey = await page.getByLabel("Your recovery key").textContent();
  expect(recoveryKey).toMatch(/^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/);
  // Nothing is stored until the recovery key is saved.
  expect(await db.select().from(vaults).where(eq(vaults.userId, userId))).toHaveLength(0);

  await page.getByRole("checkbox", { name: /saved my recovery key/ }).check();
  await page.getByRole("button", { name: "Turn on my vault" }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible({ timeout: 30_000 });

  // What someone with access to the database sees now:
  const [vault] = await db.select().from(vaults).where(eq(vaults.userId, userId));
  const storedLinks = await db.select().from(links).where(eq(links.userId, userId));
  const storedFolders = await db.select().from(folders).where(eq(folders.userId, userId));
  const everything = JSON.stringify({ vault, storedLinks, storedFolders });
  for (const secret of ["very-private", "in-the-trash", "Very private", "Thrown away", "hidden", "Nobody may read", "Secret plans", password]) {
    expect(everything).not.toContain(secret);
  }
  expect(storedLinks.every((link) => link.locked && link.url.startsWith("v1."))).toBe(true);
  expect(storedFolders.every((f) => f.locked && f.name.startsWith("v1."))).toBe(true);
  // The link is still in its folder, and the trashed one still in the Trash.
  expect(storedLinks.filter((link) => link.folderId === folder.id)).toHaveLength(1);
  expect(storedLinks.filter((link) => link.deletedAt)).toHaveLength(1);

  // After a reload, the page knows it's done.
  await page.reload();
  await expect(page.getByText("Private vault: on")).toBeVisible();
});

test("a lock that stopped halfway is finished with the vault password", async ({ page, signIn }) => {
  test.setTimeout(60_000);
  const userId = await signIn();
  await page.goto("/account");
  await page.getByRole("button", { name: "Set up a private vault…" }).click();
  await page.getByLabel("Vault password").fill(password);
  await page.getByLabel("The same password again").fill(password);
  await page.getByRole("checkbox", { name: /nobody can reset this password/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: /saved my recovery key/ }).check();
  await page.getByRole("button", { name: "Turn on my vault" }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible({ timeout: 30_000 });

  // A link saved since (or left over when the tab closed) is still readable.
  await db.insert(links).values({ userId, url: "https://example.com/left-over", title: "Left over" });
  await page.reload();
  await expect(page.getByText(/1 link or folder isn't locked yet/)).toBeVisible();

  await page.getByLabel("Vault password").fill("this is the wrong one");
  await page.getByRole("button", { name: "Finish locking" }).click();
  await expect(page.getByText("That's not your vault password.")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("button", { name: "Finish locking" }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible({ timeout: 30_000 });
  const [leftOver] = await db.select().from(links).where(and(eq(links.userId, userId)));
  expect(leftOver.locked).toBe(true);
  expect(leftOver.url).not.toContain("left-over");
});

test("a vault user unlocks with the password once per visit; Lock and a reload lock it again", async ({ page, signIn }) => {
  test.setTimeout(60_000);
  await signIn();
  await setUpVault(page);
  const saveBox = page.getByPlaceholder("Paste a link...").filter({ visible: true });

  // Straight after setting it up, the vault is open: no password again.
  await page.getByRole("link", { name: "← Your links" }).click();
  await expect(saveBox.first()).toBeVisible();

  // A reload forgets the key: the app waits for the password.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your vault is locked" })).toBeVisible();
  await expect(saveBox).toHaveCount(0);

  await page.getByLabel("Vault password").fill("this is the wrong one");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That's not your vault password.")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(saveBox.first()).toBeVisible({ timeout: 15_000 });

  // Going to the account page and back keeps it open.
  await page.getByRole("link", { name: /Test User/ }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible();
  await page.getByRole("link", { name: "← Your links" }).click();
  await expect(saveBox.first()).toBeVisible();

  // Lock in the top bar.
  await page.getByRole("button", { name: /Lock/ }).click();
  await expect(page.getByRole("heading", { name: "Your vault is locked" })).toBeVisible();
});

test("a forgotten vault password: the recovery key opens it", async ({ page, signIn }) => {
  test.setTimeout(60_000);
  await signIn();
  const recoveryKey = await setUpVault(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Forgot it? Use your recovery key" }).click();
  await page.getByLabel("Recovery key").fill(recoveryKey.toLowerCase());
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByPlaceholder("Paste a link...").filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
});

