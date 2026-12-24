/** Fills a local test account with a believable few months. Usage: node tests/support/seed.ts <email> <password> */
import { addDays, dayOf } from "../../src/lib/domain/dates.ts";

const BASE = `http://127.0.0.1:${process.env.GATEWAY_PORT ?? 54321}`;
const [email, password] = process.argv.slice(2);
const json = async (path: string, body: unknown, token?: string) => {
  const response = await fetch(BASE + path, {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
  return response.json();
};

const { access_token } = (await json("/auth/v1/token?grant_type=password", { email, password })) as { access_token: string };
const today = dayOf(new Date());
const id = () => crypto.randomUUID();
const at = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();
const done = (offset: number) => ({ completed_at: at(offset), completed_on: addDays(today, offset) });
const task = (title: string, priority: string, from: number, to: number, extra: object = {}) => ({
  id: id(), title, description: "", priority, start_date: addDays(today, from), end_date: addDays(today, to),
  start_time: null, end_time: null, deadline_date: null, deadline_time: null,
  completed_at: null, completed_on: null, set_aside: false, stamps: {}, ...extra,
});

const cnn = task("Learn convolutional neural networks", "high", -1, 3);
const past = ["Problem set", "Read a paper", "Tidy notes", "Lab write-up", "Practice quiz", "Call home"];
await json("/rest/v1/tasks", [
  cnn,
  task("Submit scholarship form", "urgent", 0, 0, { start_time: "16:00", end_time: "17:00", deadline_date: today, deadline_time: "20:00" }),
  task("Water the plants", "low", 0, 0),
  task("Revise linear algebra, chapter 4", "medium", 2, 4),
  task("Plan January reading list", "low", 6, 6),
  task("Return library books", "medium", -5, -3),
  task("Email project supervisor", "urgent", -1, -1),
  task("Sort lecture notes", "low", 0, 1, { set_aside: true }),
  task("Finish lab report", "high", -3, -2, done(-2)),
  task("Buy index cards", "low", 0, 0, done(0)),
  ...Array.from({ length: 90 }, (_, i) => {
    const offset = -4 - Math.floor(i * 1.6 + (i * i) % 5);
    return task(past[i % past.length], ["urgent", "high", "medium", "low"][i % 4], offset - (i % 9 === 0 ? 3 : 0), offset - (i % 9 === 0 ? 2 : 0), done(offset));
  }),
], access_token);
await json("/rest/v1/subtasks", ["Convolution by hand", "Padding and stride", "Train on MNIST"].map((title, position) =>
  ({ id: id(), task_id: cnn.id, title, done: position === 0, position, stamps: {} })), access_token);
await json("/rest/v1/sticky_notes", [
  { body: "You are allowed to go slowly.", color: "butter", side: "left", x: 0.4, y: 84 },
  { body: "Ask about the lab slot on Monday", color: "blush", side: "right", x: 0.6, y: 92 },
  { body: "Idea: flashcards from old quiz papers", color: "sky", side: "right", x: 0.2, y: 300 },
].map((note) => ({ ...note, id: id(), stamps: {} })), access_token);
await json("/rest/v1/focus_sessions", [0, 0, -1, -2].map((offset, i) => ({
  id: id(), task_id: cnn.id, task_title: cnn.title, started_at: at(offset - 0.02 * (i + 1)), ended_at: at(offset - 0.02 * i - 0.005),
  local_date: addDays(today, offset), planned_seconds: 1500, focused_seconds: i === 3 ? 700 : 1500, finished: i !== 3, stamps: {},
})), access_token);
console.log("Seeded.");
