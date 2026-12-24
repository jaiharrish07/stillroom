import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addTask, go, quickAdd, refocus, secondDevice, section, signUp, uploaded } from "./helpers";

test("laptop and phone stay in step", async ({ page, browser }) => {
  const email = await signUp(page);
  await addTask(page, "From the laptop", { steps: ["One"] });
  await uploaded(page);
  const phone = await secondDevice(browser, email);
  await expect(phone.getByRole("button", { name: "From the laptop", exact: true })).toBeVisible();

  await phone.getByRole("button", { name: "Complete “From the laptop”" }).tap();
  await uploaded(phone);
  await refocus(page);
  await expect(section(page, "Completed").getByText("From the laptop", { exact: true })).toBeVisible();
});

test("works offline, survives a reload, and syncs on return", async ({ page, context, browser }) => {
  const email = await signUp(page);
  await quickAdd(page, "Before the tunnel");
  await uploaded(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/")))).toBe(true);

  // Offline mode only switches on once everything is saved, so a big pile of files means a long wait.
  expect(await page.evaluate(async () => (await (await caches.open("stillroom-v1")).keys()).length)).toBeLessThan(50);

  await context.setOffline(true);
  await page.reload();
  await quickAdd(page, "Written offline");
  await expect(page.getByRole("link", { name: "Offline, saved here" })).toBeVisible();
  // A page never opened before still works.
  await page.goto("/calendar");
  await expect(page.getByRole("region", { name: "Selected day" }).getByText("Written offline")).toBeVisible();
  await page.goto("/");
  await expect(section(page, "To Do").getByRole("article")).toHaveCount(2);

  await context.setOffline(false);
  await uploaded(page);
  const phone = await secondDevice(browser, email);
  await expect(phone.getByRole("button", { name: "Written offline", exact: true })).toBeVisible();
});

test("an edit made while a sync is running goes up straight after it", async ({ page }) => {
  await signUp(page);
  await uploaded(page);
  let pulls = 0;
  await page.route("**/rest/v1/preferences*", async (route) => {
    pulls++;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await quickAdd(page, "First");
  await expect.poll(() => pulls).toBeGreaterThan(0); // the sync is now waiting on its last download
  await quickAdd(page, "Second");
  await uploaded(page);
});

test("offline edits on two devices are both kept", async ({ page, context, browser }) => {
  const email = await signUp(page);
  await quickAdd(page, "Shared task");
  await uploaded(page);
  const phone = await secondDevice(browser, email);
  await expect(phone.getByRole("button", { name: "Shared task", exact: true })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole("button", { name: "Shared task", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Renamed on the laptop");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await phone.getByRole("button", { name: "Shared task", exact: true }).tap();
  await phone.getByRole("dialog").getByText("Urgent", { exact: true }).tap();
  await phone.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await uploaded(phone);

  await context.setOffline(false);
  await uploaded(page);
  await refocus(phone);
  for (const device of [page, phone]) {
    const card = device.getByRole("article").filter({ hasText: "Renamed on the laptop" });
    await expect(card.getByText("Urgent")).toBeVisible();
  }
});

test("sticky notes keep their words, colour and place", async ({ page, browser }) => {
  const email = await signUp(page);
  await page.getByRole("button", { name: "New note" }).click();
  const note = page.getByRole("textbox", { name: "Note" });
  await note.fill("Be kind to yourself");
  await page.getByRole("button", { name: "Change colour" }).click();
  await page.getByRole("button", { name: "lilac" }).click();

  // Drop it on top of the board: it must settle in the right-hand margin instead.
  const box = (await note.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(900, 600, { steps: 8 });
  await page.mouse.up();
  await uploaded(page);
  await page.reload();
  await expect(note).toHaveValue("Be kind to yourself");
  const board = (await section(page, "Completed").boundingBox())!;
  expect((await note.boundingBox())!.x).toBeGreaterThanOrEqual(board.x + board.width);

  const phone = await secondDevice(browser, email);
  await expect(phone.getByRole("textbox", { name: "Note" })).toHaveCount(0);
  await phone.getByRole("button", { name: "Notes 1" }).tap();
  await expect(phone.getByRole("textbox", { name: "Note" })).toHaveValue("Be kind to yourself");
});

test("sign-out removes local data, and a backup restores deleted tasks", async ({ page }) => {
  await signUp(page);
  await quickAdd(page, "Precious");
  await page.getByRole("link", { name: "Settings" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download backup" }).click()]);
  const buffer = await readFile(await download.path());

  await go(page, "Desk");
  await page.getByRole("button", { name: "Precious", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete task" }).click();
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer });
  await expect(page.getByText(/Restored 1 item/)).toBeVisible();
  await uploaded(page);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).filter((d) => d.name?.startsWith("stillroom-")).length)).toBe(0);
});
