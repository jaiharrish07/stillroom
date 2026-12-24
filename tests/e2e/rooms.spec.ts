import { expect, test } from "@playwright/test";
import { addTask, go, PHONE, quickAdd, section, signUp } from "./helpers";

test("a focus session runs, is recorded and leads into a break", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-05T09:00:00+05:30") });
  await signUp(page);
  await quickAdd(page, "Deep work");
  await go(page, "Focus");
  await page.getByLabel("What are you working on?").selectOption({ label: "Deep work" });
  await page.getByRole("button", { name: "Begin" }).click();
  await page.clock.fastForward("10:00");
  await page.getByRole("button", { name: "Pause" }).click();
  await page.clock.fastForward("30:00");
  await expect(page.getByRole("timer")).toHaveText(/^1[45]:\d\d$/);
  // The timer survives a reload while running.
  await page.getByRole("button", { name: "Resume" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Deep work" })).toBeVisible();
  await page.clock.fastForward("15:02");
  await expect(page.getByText("Time to rest.", { exact: false })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveAccessibleName(/Short break/);
  await page.getByRole("button", { name: "Desk" }).click();
  await go(page, "History");
  await page.getByRole("main").getByText("Focus", { exact: true }).click();
  await expect(page.getByRole("region", { name: "Focus sessions" }).getByText("Deep work")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Focus sessions" }).getByText("25m", { exact: true })).toBeVisible();
});

test("the archive finds finished tasks by title or step", async ({ page }) => {
  await signUp(page);
  await addTask(page, "Biology revision", { steps: ["Mitochondria"] });
  await quickAdd(page, "Laundry");
  await page.getByRole("button", { name: "Complete “Biology revision”" }).click();
  await page.getByRole("button", { name: "Complete “Laundry”" }).click();
  await go(page, "History");
  await page.getByText("Archive", { exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 completed tasks" })).toBeVisible();
  await page.getByLabel("Search completed tasks").fill("mito");
  await expect(page.getByRole("button", { name: "Biology revision", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Laundry", exact: true })).toHaveCount(0);
});

test("wrong passwords and bad input are explained", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await page.getByLabel("Email").fill("nobody@example.test");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
});

test("no view scrolls sideways at any size", async ({ page }) => {
  await signUp(page);
  await addTask(page, "Averyveryveryverylongwordwithoutanyspaces".repeat(3), { end: "2199-01-01" });
  for (const path of ["/", "/week", "/calendar", "/history", "/settings", "/focus"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1180, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      // Polled, because the layout follows the new width a frame later.
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test.describe("phone", () => {
  test.use(PHONE);

  test("sections, days and notes work by touch", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-01-07T09:00:00+05:30") });
    await signUp(page);
    await quickAdd(page, "Phone task");
    await page.getByRole("button", { name: "Complete “Phone task”" }).tap();
    await page.getByRole("button", { name: /^Completed/ }).tap();
    await expect(section(page, "Completed").getByText("Phone task", { exact: true })).toBeInViewport();

    await go(page, "Week");
    await expect(page.getByRole("button", { name: /Wednesday 7 January/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /Sunday 11 January/ }).tap();
    await expect(page.getByRole("heading", { name: "Sunday 11 January" })).toBeInViewport();
    await expect(page.getByRole("button", { name: /Sunday 11 January/ })).toHaveAttribute("aria-pressed", "true");
  });
});
