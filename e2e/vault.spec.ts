import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { folders, links, vaults } from "../db/schema";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, saveLink, test } from "./fixtures";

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
  // Locked on this device, the vault password finishes the job.
  await db.insert(links).values({ userId, url: "https://example.com/left-over", title: "Left over" });
  await page.getByRole("button", { name: "🔒 Lock" }).click();
  await page.reload();
  await expect(page.getByText(/1 link or folder isn't locked yet/)).toBeVisible();

  await expect(page.getByRole("button", { name: "Finish locking" })).toHaveCount(0);
  await page.getByLabel("Vault password").fill("this is the wrong one");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That's not your vault password.")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.getByRole("button", { name: "Finish locking" }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible({ timeout: 30_000 });
  const [leftOver] = await db.select().from(links).where(and(eq(links.userId, userId)));
  expect(leftOver.locked).toBe(true);
  expect(leftOver.url).not.toContain("left-over");
});

test("the vault stays open on this device until Lock, unless told not to", async ({ page, signIn }) => {
  test.setTimeout(60_000);
  await signIn();
  await setUpVault(page);
  const saveBox = page.getByPlaceholder("Paste a link...").filter({ visible: true });

  // Straight after setting it up, the vault is open, and a reload keeps it so.
  await page.getByRole("link", { name: "← Your links" }).click();
  await expect(saveBox.first()).toBeVisible();
  await page.reload();
  await expect(saveBox.first()).toBeVisible({ timeout: 15_000 });

  // Lock in the top bar forgets it here, after a reload too.
  await page.getByRole("button", { name: "🔒 Lock" }).click();
  await expect(page.getByRole("heading", { name: "Your vault is locked" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your vault is locked" })).toBeVisible();
  await expect(saveBox).toHaveCount(0);

  await page.getByLabel("Vault password").fill("this is the wrong one");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That's not your vault password.")).toBeVisible({ timeout: 15_000 });

  // Open for this visit only: a reload locks it again.
  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("checkbox", { name: "Keep it open on this device" }).uncheck();
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(saveBox.first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("link", { name: /Test User/ }).click();
  await expect(page.getByText("Private vault: on")).toBeVisible();
  await page.getByRole("link", { name: "← Your links" }).click();
  await expect(saveBox.first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your vault is locked" })).toBeVisible();

  // Kept open (the default): it survives a reload again.
  await unlock(page);
  await page.reload();
  await expect(saveBox.first()).toBeVisible({ timeout: 15_000 });
});

test("a forgotten vault password: the recovery key opens it", async ({ page, signIn }) => {
  test.setTimeout(60_000);
  await signIn();
  const recoveryKey = await setUpVault(page);
  await page.goto("/");
  await page.getByRole("button", { name: "🔒 Lock" }).click();
  await page.getByRole("button", { name: "Forgot it? Use your recovery key" }).click();
  await page.getByLabel("Recovery key").fill(recoveryKey.toLowerCase());
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByPlaceholder("Paste a link...").filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
});

// The unlock screen, then the app.
async function unlock(page: Page) {
  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByPlaceholder("Paste a link...").filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
}

test("with the vault open, the app works as always, and the database only ever gets locked text", async ({ page, signIn }) => {
  test.setTimeout(90_000);
  const userId = await signIn();
  await db.insert(links).values({ userId, url: "https://example.com/from-before", title: "From before the vault", tags: ["old"] });
  await setUpVault(page);

  // Links locked during setup show unlocked, with their tags.
  await page.goto("/?list=all");
  await expect(page.getByRole("link", { name: "From before the vault" })).toBeVisible();
  await expect(page.getByRole("button", { name: "#old" }).first()).toBeVisible();

  // Save, edit, make a folder: as without a vault.
  await saveLink(page, "https://example.com/brand-new", "Brand new secret");
  await expect(page.getByRole("link", { name: "Brand new secret" })).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Edited secret");
  await page.getByRole("textbox", { name: "Tags", exact: true }).fill("private, Plans");
  await page.getByRole("textbox", { name: "Note" }).fill("Only I can read this");
  await page.getByRole("button", { name: "Save" }).nth(1).click();
  await expect(page.getByText("Only I can read this")).toBeVisible();

  await page.getByRole("button", { name: "+ New folder" }).filter({ visible: true }).first().click();
  await page.getByRole("textbox", { name: "Folder name" }).filter({ visible: true }).fill("Secret folder");
  await page.getByRole("button", { name: "Create" }).filter({ visible: true }).click();
  await expect(page.getByRole("button", { name: "Secret folder" }).first()).toBeVisible();
  // The server can't compare locked names, so the browser does.
  await page.getByRole("button", { name: "+ New folder" }).filter({ visible: true }).first().click();
  await page.getByRole("textbox", { name: "Folder name" }).filter({ visible: true }).fill("secret folder");
  await page.getByRole("button", { name: "Create" }).filter({ visible: true }).click();
  await expect(page.getByText('You already have a folder called "secret folder".')).toBeVisible();

  // Searching happens in the browser, on the opened links.
  await page.getByRole("searchbox", { name: "Search links" }).filter({ visible: true }).first().fill("edited");
  await expect(page.getByRole("link", { name: "Edited secret" })).toBeVisible();
  await expect(page.getByRole("link", { name: "From before the vault" })).toBeHidden();

  // All of it is still there after a reload (once the saves have landed)...
  await expect(async () => {
    await page.goto("/?list=all");
    await expect(page.getByRole("link", { name: "Edited secret" })).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 45_000 });
  await expect(page.getByText("Only I can read this")).toBeVisible();
  await expect(page.getByRole("button", { name: "Secret folder" }).first()).toBeVisible();

  // ...and none of it is readable in the database.
  const storedLinks = await db.select().from(links).where(eq(links.userId, userId));
  const storedFolders = await db.select().from(folders).where(eq(folders.userId, userId));
  expect(storedLinks).toHaveLength(2);
  expect(storedLinks.every((link) => link.locked) && storedFolders.every((folder) => folder.locked)).toBe(true);
  const everything = JSON.stringify({ storedLinks, storedFolders });
  for (const secret of ["from-before", "brand-new", "Brand new", "Edited", "private", "plans", "Only I can read", "Secret folder", "From before"]) {
    expect(everything).not.toContain(secret);
  }
});


test("saving from anywhere locks the link in the browser, and spots one saved twice", async ({ page, signIn }) => {
  test.setTimeout(90_000);
  const userId = await signIn();
  await setUpVault(page);
  await page.getByRole("button", { name: "🔒 Lock" }).click();

  const share = (url: string, title: string) =>
    page.goto("/share?url=" + encodeURIComponent(url) + "&title=" + encodeURIComponent(title));

  // Locked: the share page asks for the password first.
  await share("https://example.com/shared-secret", "Shared secret");
  await expect(page.getByText("Your private vault is locked.")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.getByRole("combobox", { name: "Save to folder" }).selectOption({ label: "New folder…" });
  await page.getByRole("textbox", { name: "New folder name" }).fill("Shared folder");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("combobox", { name: "Save to folder" })).toHaveValue(/.+/);
  await page.getByRole("button", { name: "Save link" }).click();
  await expect(page.getByText("Saved to Linkwell in Shared folder.")).toBeVisible();

  // Kept open: the next one saves straight away, and the same link isn't saved twice.
  await share("https://example.com/shared-secret", "Shared secret");
  await page.getByRole("button", { name: "Save link" }).click();
  await expect(page.getByText("You already saved this link!")).toBeVisible();

  const storedLinks = await db.select().from(links).where(eq(links.userId, userId));
  const storedFolders = await db.select().from(folders).where(eq(folders.userId, userId));
  expect(storedLinks).toHaveLength(1);
  expect(storedLinks[0].locked && storedFolders[0].locked).toBe(true);
  expect(JSON.stringify({ storedLinks, storedFolders })).not.toMatch(/shared|Shared/);

  // And it opens in the app.
  await page.goto("/?list=all");
  await expect(page.getByRole("link", { name: "Shared secret" })).toBeVisible({ timeout: 15_000 });
});

test("a vault user imports and exports bookmarks, made and read in the browser", async ({ page, signIn }) => {
  test.setTimeout(90_000);
  const userId = await signIn();
  await setUpVault(page);

  const file = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
    <DT><H3>Imported secrets</H3>
    <DL><p>
        <DT><A HREF="https://example.com/imported-secret">Imported secret</A>
    </DL><p>
    <DT><A HREF="https://example.com/loose-secret">Loose secret</A>
</DL><p>`;
  await page.getByLabel("Choose bookmarks file").setInputFiles({ name: "bookmarks.html", mimeType: "text/html", buffer: Buffer.from(file) });
  await expect(page.getByText("Found 2 links in 1 folder.")).toBeVisible();
  await page.getByRole("button", { name: "Import 2 links" }).click();
  await expect(page.getByText("Imported 2 links.")).toBeVisible({ timeout: 30_000 });

  const storedLinks = await db.select().from(links).where(eq(links.userId, userId));
  const storedFolders = await db.select().from(folders).where(eq(folders.userId, userId));
  expect(storedLinks).toHaveLength(2);
  expect(storedLinks.every((link) => link.locked) && storedFolders.every((folder) => folder.locked)).toBe(true);
  expect(JSON.stringify({ storedLinks, storedFolders })).not.toMatch(/secret/i);

  // The download is made in the browser, readable for the user.
  await page.reload();
  const downloadStarted = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download bookmarks file" }).click();
  const download = await downloadStarted;
  expect(download.suggestedFilename()).toMatch(/^linkwell-bookmarks-\d{4}-\d{2}-\d{2}\.html$/);
  const exported = (await readFile(await download.path())).toString();
  expect(exported).toContain('<A HREF="https://example.com/imported-secret"');
  expect(exported).toContain("<H3");
  expect(exported).toContain("Imported secrets");
});

test("changing the vault password: the old one stops working, the recovery key doesn't", async ({ page, signIn }) => {
  test.setTimeout(90_000);
  await signIn();
  const recoveryKey = await setUpVault(page);
  const newPassword = "a whole new vault password";

  await page.getByRole("button", { name: "Change vault password…" }).click();
  await page.getByLabel("Current vault password").fill("this is the wrong one");
  await page.getByLabel("New vault password").fill(newPassword);
  await page.getByLabel("The same password again").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That's not your current vault password.")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Current vault password").fill(password);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your vault password is changed.")).toBeVisible({ timeout: 15_000 });

  await page.goto("/");
  await page.getByRole("button", { name: "🔒 Lock" }).click();
  await page.getByLabel("Vault password").fill(password);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That's not your vault password.")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Vault password").fill(newPassword);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByPlaceholder("Paste a link...").filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "🔒 Lock" }).click();
  await page.getByRole("button", { name: "Forgot it? Use your recovery key" }).click();
  await page.getByLabel("Recovery key").fill(recoveryKey);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByPlaceholder("Paste a link...").filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
});

test("turning the vault off stores everything readable again, and the app works as before", async ({ page, signIn }) => {
  test.setTimeout(90_000);
  const userId = await signIn();
  const [folder] = await db.insert(folders).values({ userId, name: "Coming back" }).returning({ id: folders.id });
  await db.insert(links).values([
    { userId, url: "https://example.com/coming-back", title: "Coming back", tags: ["back"], note: "Readable again", folderId: folder.id },
    { userId, url: "https://example.com/trashed-back", title: "Trashed and back", deletedAt: new Date() },
  ]);
  await setUpVault(page);
  expect((await db.select().from(links).where(eq(links.userId, userId))).every((link) => link.locked)).toBe(true);

  await page.getByRole("button", { name: "Turn off private vault…" }).click();
  const turnOff = page.getByRole("button", { name: "Turn off my vault" });
  await expect(turnOff).toBeDisabled();
  await page.getByRole("checkbox", { name: "I understand my links will be stored readable again." }).check();
  await turnOff.click();
  await expect(page.getByRole("button", { name: "Set up a private vault…" })).toBeVisible({ timeout: 30_000 });

  const storedLinks = await db.select().from(links).where(eq(links.userId, userId));
  const storedFolders = await db.select().from(folders).where(eq(folders.userId, userId));
  expect(await db.select().from(vaults).where(eq(vaults.userId, userId))).toHaveLength(0);
  expect(storedLinks.some((link) => link.locked) || storedFolders.some((f) => f.locked)).toBe(false);
  const backAgain = storedLinks.find((link) => link.url === "https://example.com/coming-back")!;
  expect(backAgain).toMatchObject({ title: "Coming back", tags: ["back"], note: "Readable again", folderId: folder.id });
  expect(storedLinks.find((link) => link.url === "https://example.com/trashed-back")?.deletedAt).toBeTruthy();
  expect(storedFolders[0].name).toBe("Coming back");

  // No unlock screen and no Lock button: the normal app.
  await page.goto("/?list=all");
  await expect(page.getByRole("link", { name: "Coming back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "🔒 Lock" })).toHaveCount(0);
  await saveLink(page, "https://example.com/after-the-vault", "After the vault");
  await expect(page.getByRole("link", { name: "After the vault" }).first()).toBeVisible();
});
