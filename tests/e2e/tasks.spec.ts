import { expect, test } from "@playwright/test";
import { addTask, drag, go, quickAdd, section, signUp } from "./helpers";

const CNN = "Learn Convolutional Neural Networks";

test("a multi-day task is one task everywhere", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-05T09:00:00+05:30") });
  await signUp(page);
  await addTask(page, CNN, { start: "2026-01-04", end: "2026-01-08", priority: "High" });

  await go(page, "Week");
  const week = page.getByRole("main");
  await expect(week.getByRole("button", { name: `High priority: ${CNN}` })).toHaveCount(4); // 5th to 8th
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(week.getByRole("button", { name: `High priority: ${CNN}` })).toHaveCount(1); // Sunday the 4th

  await go(page, "Calendar");
  for (const day of [3, 4, 5, 6, 7, 8, 9]) {
    const count = day >= 4 && day <= 8 ? "1 task" : "no tasks";
    await expect(page.getByRole("button", { name: new RegExp(`day,? ${day} January, ${count}`) })).toBeVisible();
  }

  // Complete it from the 6th; every other day and view follows.
  await page.clock.setSystemTime(new Date("2026-01-06T10:00:00+05:30"));
  await page.getByRole("button", { name: /day,? 6 January/ }).first().click();
  await page.getByRole("region", { name: "Selected day" }).getByRole("button", { name: `Complete “${CNN}”` }).click();
  await go(page, "Week");
  await expect(week.getByRole("button", { name: `Restore “${CNN}”` })).toHaveCount(4);
  await go(page, "Desk");
  await expect(section(page, "Completed").getByText(CNN, { exact: true })).toBeVisible();
  await expect(section(page, "To Do").getByText(CNN)).toHaveCount(0);
});

test("an unfinished task moves to Pending at midnight and carries forward once a day", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-08T23:58:00+05:30") });
  await signUp(page);
  await addTask(page, CNN, { start: "2026-01-04", end: "2026-01-08" });
  await expect(section(page, "To Do").getByText(CNN, { exact: true })).toBeVisible();

  await page.clock.fastForward("03:00");
  await expect(section(page, "Pending").getByText("1 day overdue")).toBeVisible();
  await expect(section(page, "To Do").getByText(CNN)).toHaveCount(0);

  // The laptop sleeps for two days.
  await page.clock.fastForward("48:00:00");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(section(page, "Pending").getByText("3 days overdue")).toBeVisible();
  await expect(section(page, "Pending").getByText("was due 8 Jan")).toBeVisible();
  await expect(section(page, "Pending").getByRole("article")).toHaveCount(1);

  await go(page, "Calendar");
  await expect(page.getByRole("region", { name: "Selected day" }).getByText(CNN)).toHaveCount(1);
  await go(page, "Desk");

  // Going back to To Do needs a new day, and then the overdue spell is over.
  await drag(page, section(page, "Pending").getByRole("article"), section(page, "To Do"));
  await page.getByRole("dialog").getByRole("button", { name: "Today" }).click();
  await expect(section(page, "To Do").getByText(CNN, { exact: true })).toBeVisible();
  await expect(page.getByText("overdue")).toHaveCount(0);
  await go(page, "History");
  await page.getByText("Pending", { exact: true }).click();
  await expect(page.getByText(/due 8 Jan, 3 days over/)).toBeVisible();
});

test("create, edit, drag, restore, delete and undo", async ({ page }) => {
  await signUp(page);
  await addTask(page, "Essay", { priority: "Urgent", steps: ["Outline", "Draft"] });
  await expect(section(page, "To Do").getByText("0/2")).toBeVisible();

  await page.getByRole("button", { name: "Essay", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Done: Outline").click();
  await expect(dialog.getByLabel("Done: Outline")).toBeChecked();
  await dialog.getByLabel("Title").fill("History essay");
  await dialog.getByLabel("Ends").fill("2020-01-01");
  await expect(dialog.getByText("This is before the start date")).toBeVisible();
  await dialog.getByLabel("Ends").fill("2199-01-01");
  await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await expect(section(page, "To Do").getByText("History essay", { exact: true })).toBeVisible();
  await expect(section(page, "To Do").getByText("1/2")).toBeVisible();
  await expect(section(page, "To Do").getByText("Urgent")).toBeVisible();

  const card = page.getByRole("article").filter({ hasText: "History essay" });
  await drag(page, card, section(page, "Pending"));
  await expect(section(page, "Pending").getByText("set aside")).toBeVisible();
  await drag(page, card, section(page, "Completed"));
  await expect(section(page, "Completed").getByRole("article")).toHaveCount(1);
  await expect(section(page, "Completed").getByText("Urgent")).toBeVisible();
  await section(page, "Completed").getByRole("button", { name: /Restore/ }).click();
  await expect(section(page, "To Do").getByRole("article")).toHaveCount(1);

  await page.getByRole("button", { name: "History essay", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete task" }).click();
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByRole("status").locator("div").filter({ hasText: "Deleted" }).getByRole("button", { name: "Undo" }).click();
  await expect(section(page, "To Do").getByRole("article")).toHaveCount(1);
});

test("cards can be moved with the keyboard alone", async ({ page }) => {
  await signUp(page);
  await quickAdd(page, "Keyboard task");
  await page.getByRole("button", { name: "Move “Keyboard task”" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(/Over To Do/)).toBeAttached();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/Over Pending/)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(section(page, "Pending").getByRole("article")).toHaveCount(1);
});

test("dragging in the week planner reschedules the whole task", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-05T09:00:00+05:30") });
  await signUp(page);
  await addTask(page, "Move me", { start: "2026-01-05", end: "2026-01-06" });
  await go(page, "Week");
  const day = (name: string) => page.getByRole("region", { name });
  await drag(page, day("Monday").getByRole("button", { name: /priority: Move me/ }), day("Thursday"));
  await expect(day("Thursday").getByText("day 1 of 2")).toBeVisible();
  await expect(day("Friday").getByText("day 2 of 2")).toBeVisible();
  await expect(day("Monday").getByText("Move me")).toHaveCount(0);
});

test("tasks can be created from a calendar day", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-05T09:00:00+05:30") });
  await signUp(page);
  await go(page, "Calendar");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "February 2026" })).toBeVisible();
  await page.getByRole("button", { name: /14 February/ }).first().click();
  await page.getByRole("region", { name: "Selected day" }).getByRole("button", { name: "Add" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Valentine lunch");
  await page.getByRole("dialog").getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("button", { name: /14 February, 1 task/ })).toBeVisible();
});
