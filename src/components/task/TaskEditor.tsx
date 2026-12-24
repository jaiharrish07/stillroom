"use client";

import { Archive, ArchiveRestore, Check, Lamp, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import { toInput } from "@/lib/db/repo";
import { addDays, daysBetween, friendlyDay, isDay, shortDay, type Day } from "@/lib/domain/dates";
import { daysOverdue, isOverdue } from "@/lib/domain/tasks";
import { PRIORITIES, type Task } from "@/lib/domain/types";
import { validateTask, type FieldErrors, type TaskInput } from "@/lib/domain/validation";
import { useClock } from "@/state/clock";
import { closeEditor, useEditor } from "@/state/editor";
import { useRoom, useTask } from "@/state/room";
import { useTimerControls } from "@/state/timer";
import { toastError } from "@/state/toasts";
import { goTo } from "@/state/view";
import { PRIORITY_LABEL, PriorityMark } from "./Priority";
import { overdueText } from "./TaskFacts";
import { useTaskActions } from "./useTaskActions";

const AUTOSAVE_MS = 400;

/** Renders whichever task dialog is open. Mounted once. */
export function TaskDialogs() {
  const editor = useEditor();
  const task = useTask(editor && "taskId" in editor ? editor.taskId : null);
  if (!editor) return null;
  if (editor.mode === "new") return <NewTask key={`${editor.day}${editor.title}`} day={editor.day} title={editor.title ?? ""} />;
  // The task may have just been deleted here or on another device.
  if (!task) return null;
  return editor.mode === "edit" ? <EditTask key={task.id} task={task} /> : <Reschedule key={task.id} task={task} />;
}

function NewTask({ day, title }: { day: Day; title: string }) {
  const { repo } = useRoom();
  const [form, setForm] = useState<TaskInput>({
    title, description: "", priority: "medium", start_date: day, end_date: day,
    start_time: null, end_time: null, deadline_date: null, deadline_time: null,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [steps, setSteps] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = validateTask(form);
    if (!result.ok) return setErrors(result.errors);
    setSaving(true);
    try {
      await repo.createTask(result.value, [...steps, draft]);
      closeEditor();
    } catch (error) {
      setSaving(false);
      toastError(error);
      setErrors({ title: "This couldn't be saved. Please try again." });
    }
  };

  return (
    <Dialog
      title="A new task"
      onClose={closeEditor}
      footer={<>
        <Button onClick={closeEditor} variant="quiet" className="ml-auto">Cancel</Button>
        <Button type="submit" form="new-task" variant="solid" disabled={saving}>Add task</Button>
      </>}
    >
      <form id="new-task" onSubmit={submit} noValidate className="space-y-5">
        <TaskFields form={form} errors={errors} autoFocus onChange={(patch) => { setForm({ ...form, ...patch }); setErrors({}); }} />
        <Steps
          items={steps.map((step, i) => ({ id: String(i), title: step, done: false }))}
          draft={draft} onDraft={setDraft}
          onAdd={(step) => setSteps([...steps, step])}
          onRename={(id, value) => setSteps(steps.map((s, i) => (String(i) === id ? value : s)))}
          onRemove={(id) => setSteps(steps.filter((_, i) => String(i) !== id))}
        />
      </form>
    </Dialog>
  );
}

function EditTask({ task }: { task: Task }) {
  const { repo, subtasks } = useRoom();
  const { today } = useClock();
  const actions = useTaskActions();
  const timer = useTimerControls();
  const [form, setForm] = useState<TaskInput>(() => toInput(task));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const pending = useRef<Partial<TaskInput>>({});
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = async () => {
    clearTimeout(saveTimer.current);
    const changes = pending.current;
    if (Object.keys(changes).length === 0) return;
    pending.current = {};
    try {
      await repo.updateTask(task.id, changes);
      setState("saved");
    } catch (error) {
      setState("idle");
      toastError(error);
    }
  };

  const change = (patch: Partial<TaskInput>) => {
    const next = { ...form, ...patch };
    setForm(next);
    // Edits wait here until the whole form is valid, then go together.
    pending.current = { ...pending.current, ...patch };
    clearTimeout(saveTimer.current);
    const result = validateTask(next);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return setState("idle");
    setState("saving");
    saveTimer.current = setTimeout(() => void save(), AUTOSAVE_MS);
  };

  const close = async () => {
    if (validateTask(form).ok) await save();
    if (draft.trim()) await repo.addSubtask(task.id, draft).catch(toastError);
    closeEditor();
  };
  const closeThen = async (action: () => unknown) => { await close(); await action(); };

  // Leaving the page or switching apps also saves.
  const saveNow = useRef(save);
  useEffect(() => { saveNow.current = async () => { if (validateTask(form).ok) await save(); }; });
  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") void saveNow.current(); };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, []);

  const steps = subtasks.get(task.id) ?? [];
  const done = task.completed_at !== null;
  const late = daysOverdue(task, today);

  return (
    <Dialog
      title="Task"
      onClose={() => void close()}
      footer={<>
        <IconButton icon={Trash2} label="Delete task" onClick={() => void closeThen(() => actions.remove(task))} className="text-danger" />
        {!done && !isOverdue(task, today) && (
          <IconButton
            icon={task.set_aside ? ArchiveRestore : Archive}
            label={task.set_aside ? "Move back to To Do" : "Set aside in Pending"}
            onClick={() => void closeThen(() => actions.move(task, task.set_aside ? "todo" : "pending"))}
          />
        )}
        {!done && <IconButton icon={Lamp} label="Focus on this" onClick={() => void closeThen(() => { timer.choose(task.id); goTo("focus"); })} />}
        <span className="ml-auto text-sm text-ink-soft" role="status">
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}
        </span>
        <Button variant={done ? "outline" : "solid"} onClick={() => void closeThen(() => actions.toggle(task))}>
          {done ? "Restore" : <><Check size={18} aria-hidden /> Complete</>}
        </Button>
      </>}
    >
      <div className="space-y-5">
        {(late > 0 || done) && (
          <p className="rounded-xl bg-paper-dim px-3 py-2 text-sm">
            {done
              ? `Completed ${friendlyDay(task.completed_on!, today)}.`
              : <><strong className="text-danger">{overdueText(late)}.</strong> It stays on today&rsquo;s list until you complete it or give it new dates.</>}
          </p>
        )}
        <TaskFields form={form} errors={errors} onChange={change} />
        <Steps
          items={steps} draft={draft} onDraft={setDraft}
          onAdd={(title) => void repo.addSubtask(task.id, title).catch(toastError)}
          onToggle={(id, value) => void repo.updateSubtask(id, { done: value }).catch(toastError)}
          onRename={(id, title) => { if (title.trim()) void repo.updateSubtask(id, { title }).catch(toastError); }}
          onRemove={(id) => void repo.deleteSubtask(id).catch(toastError)}
        />
      </div>
    </Dialog>
  );
}

function TaskFields({ form, errors, onChange, autoFocus }: {
  form: TaskInput; errors: FieldErrors; onChange: (patch: Partial<TaskInput>) => void; autoFocus?: boolean;
}) {
  const [showSlot, setShowSlot] = useState(form.start_time !== null);
  const [showDeadline, setShowDeadline] = useState(form.deadline_date !== null);
  const days = isDay(form.start_date) && isDay(form.end_date) ? daysBetween(form.start_date, form.end_date) + 1 : 0;

  const moveStart = (start_date: Day) => {
    // Moving the start past the end keeps the task's length instead of showing an error.
    const shouldShift = isDay(start_date) && days > 0 && start_date > form.end_date;
    onChange(shouldShift ? { start_date, end_date: addDays(start_date, days - 1) } : { start_date });
  };

  return (
    <>
      <Field label="Title" error={errors.title}>
        {(props) => (
          <input {...props} className="field text-lg font-semibold" value={form.title} maxLength={200} autoFocus={autoFocus}
            placeholder="Learn convolutional neural networks" onChange={(e) => onChange({ title: e.target.value })} />
        )}
      </Field>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Priority</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {PRIORITIES.map((priority) => (
            <label key={priority} className="cursor-pointer">
              <input type="radio" name="priority" className="peer sr-only" checked={form.priority === priority} onChange={() => onChange({ priority })} />
              <span
                className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-transparent text-sm font-semibold peer-checked:border-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum sm:flex-row sm:gap-1.5"
                style={{ background: `var(--${priority}-wash)` }}
              >
                <PriorityMark priority={priority} />{PRIORITY_LABEL[priority]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <div className="grid grid-cols-2 gap-3 *:min-w-0">
          <Field label="Starts" error={errors.start_date}>
            {(props) => <input {...props} type="date" className="field" value={form.start_date} onChange={(e) => moveStart(e.target.value)} />}
          </Field>
          <Field label="Ends" error={errors.end_date}>
            {(props) => <input {...props} type="date" className="field" value={form.end_date} min={form.start_date} onChange={(e) => onChange({ end_date: e.target.value })} />}
          </Field>
        </div>
        {days > 1 && <p className="mt-1 text-sm text-ink-soft">On your list for {days} days, as one task.</p>}
      </div>

      {showSlot && (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3">
          <Field label="From" error={errors.start_time}>
            {(props) => <input {...props} type="time" className="field" value={form.start_time ?? ""} onChange={(e) => onChange({ start_time: e.target.value || null })} />}
          </Field>
          <Field label="Until (optional)" error={errors.end_time}>
            {(props) => <input {...props} type="time" className="field" value={form.end_time ?? ""} onChange={(e) => onChange({ end_time: e.target.value || null })} />}
          </Field>
          <IconButton icon={X} label="Remove time slot" className="mt-6" onClick={() => { setShowSlot(false); onChange({ start_time: null, end_time: null }); }} />
        </div>
      )}

      {showDeadline && (
        <div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3">
            <Field label="Deadline" error={errors.deadline_date}>
              {(props) => <input {...props} type="date" className="field" value={form.deadline_date ?? ""} onChange={(e) => onChange({ deadline_date: e.target.value || null })} />}
            </Field>
            <Field label="At (optional)" error={errors.deadline_time}>
              {(props) => <input {...props} type="time" className="field" value={form.deadline_time ?? ""} onChange={(e) => onChange({ deadline_time: e.target.value || null })} />}
            </Field>
            <IconButton icon={X} label="Remove deadline" className="mt-6" onClick={() => { setShowDeadline(false); onChange({ deadline_date: null, deadline_time: null }); }} />
          </div>
          {form.deadline_date && form.deadline_date < form.end_date && (
            <p className="mt-1 text-sm text-ink-soft">Your last planned day is after this deadline.</p>
          )}
        </div>
      )}

      {(!showSlot || !showDeadline) && (
        <div className="flex flex-wrap gap-2">
          {!showSlot && <Button onClick={() => setShowSlot(true)}><Plus size={16} aria-hidden /> Time slot</Button>}
          {!showDeadline && <Button onClick={() => { setShowDeadline(true); onChange({ deadline_date: form.end_date }); }}><Plus size={16} aria-hidden /> Deadline</Button>}
        </div>
      )}

      <Field label="Notes" error={errors.description}>
        {(props) => (
          <textarea {...props} className="field min-h-24 resize-y" value={form.description} maxLength={5000}
            placeholder="Links, page numbers, anything useful" onChange={(e) => onChange({ description: e.target.value })} />
        )}
      </Field>
    </>
  );
}

function Steps({ items, draft, onDraft, onAdd, onToggle, onRename, onRemove }: {
  items: { id: string; title: string; done: boolean }[];
  draft: string;
  onDraft: (value: string) => void;
  onAdd: (title: string) => void;
  onToggle?: (id: string, done: boolean) => void;
  onRename: (id: string, title: string) => void;
  onRemove: (id: string) => void;
}) {
  const add = () => {
    if (!draft.trim()) return;
    onAdd(draft.trim());
    onDraft("");
  };
  return (
    <section aria-label="Steps">
      <h3 className="mb-1 font-sans text-sm font-semibold">Steps</h3>
      <ul>
        {items.map((step) => (
          <li key={step.id} className="flex items-center gap-1 border-b border-line">
            {onToggle && (
              <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                <input type="checkbox" className="size-5 accent-plum" checked={step.done} aria-label={`Done: ${step.title}`} onChange={(e) => onToggle(step.id, e.target.checked)} />
              </label>
            )}
            <input
              aria-label="Step" maxLength={200} defaultValue={step.title} key={step.title}
              className={cx("min-h-11 min-w-0 flex-1 bg-transparent px-1", step.done && "text-ink-soft line-through")}
              onBlur={(e) => { if (e.target.value.trim() !== step.title) onRename(step.id, e.target.value); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            />
            <IconButton icon={X} size={16} label={`Remove step “${step.title}”`} onClick={() => onRemove(step.id)} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <input
          className="field" aria-label="Add a step" placeholder="Add a step" maxLength={200} value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <Button onClick={add} disabled={!draft.trim()}>Add</Button>
      </div>
    </section>
  );
}

/** Asked when an overdue task is moved back to To Do: it needs a day to live on. */
function Reschedule({ task }: { task: Task }) {
  const { repo } = useRoom();
  const { today } = useClock();
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string>();
  const length = daysBetween(task.start_date, task.end_date);

  const moveTo = async (start: Day) => {
    if (!isDay(start)) return setError("Choose a valid date");
    if (start < today) return setError("Choose today or later");
    try {
      await repo.reschedule(task.id, { start_date: start, end_date: start });
      closeEditor();
    } catch {
      setError("That date didn't work. Try another.");
    }
  };

  return (
    <Dialog title="When will you pick this up?" onClose={closeEditor}>
      <p className="font-semibold break-words">{task.title}</p>
      <p className="mt-1 text-sm text-ink-soft">
        It was planned for {length ? `${shortDay(task.start_date)} – ${shortDay(task.end_date)}` : shortDay(task.end_date)}. The old dates stay in your history.
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Button variant="solid" onClick={() => void moveTo(today)}>Today</Button>
        <Button onClick={() => void moveTo(addDays(today, 1))}>Tomorrow</Button>
        <Button onClick={() => void moveTo(addDays(today, 7))}>In a week</Button>
      </div>
      <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void moveTo(date); }}>
        <div className="flex-1">
          <Field label="Or choose a day" error={error}>
            {(props) => <input {...props} type="date" className="field" min={today} value={date} onChange={(e) => { setDate(e.target.value); setError(undefined); }} />}
          </Field>
        </div>
        <Button type="submit">Move</Button>
      </form>
    </Dialog>
  );
}
