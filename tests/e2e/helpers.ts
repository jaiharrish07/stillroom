import { expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";

export const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const PASSWORD = "a-local-test-password";

export async function signUp(page: Page): Promise<string> {
  const email = `${crypto.randomUUID()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your desk" })).toBeAttached();
  return email;
}

export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your desk" })).toBeAttached();
}

export async function secondDevice(browser: Browser, email: string, options: BrowserContextOptions = PHONE): Promise<Page> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await signIn(page, email);
  return page;
}

export async function addTask(page: Page, title: string, fields: { start?: string; end?: string; priority?: string; steps?: string[] } = {}): Promise<void> {
  await page.getByRole("button", { name: "New task with details" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  if (fields.priority) await dialog.getByText(fields.priority, { exact: true }).click();
  if (fields.start) await dialog.getByLabel("Starts").fill(fields.start);
  if (fields.end) await dialog.getByLabel("Ends").fill(fields.end);
  for (const step of fields.steps ?? []) {
    await dialog.getByLabel("Add a step").fill(step);
    await dialog.getByLabel("Add a step").press("Enter");
  }
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toBeHidden();
}

export const quickAdd = async (page: Page, title: string) => {
  await page.getByLabel("Jot down a task").fill(title);
  await page.getByLabel("Jot down a task").press("Enter");
};

export const go = (page: Page, view: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: view }).click();

/** A mouse drag with movement in between, as a hand makes it. */
export async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.scrollIntoViewIfNeeded();
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 4, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

/** Coming back to the app is one of the moments it syncs. */
export const refocus = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

/** Waits until every local change has reached the server. */
export async function uploaded(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(async () => {
    const name = (await indexedDB.databases()).find((d) => d.name?.startsWith("stillroom-"))!.name!;
    const db = await new Promise<IDBDatabase>((resolve) => { const r = indexedDB.open(name); r.onsuccess = () => resolve(r.result); });
    const counts = await Promise.all(["tasks", "subtasks", "sticky_notes", "task_events", "focus_sessions", "preferences"].map((store) =>
      new Promise<number>((resolve) => { const r = db.transaction(store).objectStore(store).index("_dirty").count(1); r.onsuccess = () => resolve(r.result); })));
    db.close();
    return counts.reduce((a, b) => a + b, 0);
  })).toBe(0);
}

export const section = (page: Page, name: "To Do" | "Pending" | "Completed") => page.getByRole("region", { name, exact: true });
