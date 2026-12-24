"use client";

import { Download, FileSpreadsheet, LogOut, RefreshCw, Smartphone, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Switch } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Segmented";
import { AuthForm } from "@/features/auth/AuthScreen";
import { TimerLengths } from "@/features/focus/FocusView";
import { exportBackup, restoreBackup, tasksToCsv } from "@/lib/db/backup";
import { TABLES } from "@/lib/domain/types";
import { signOut, useAuth } from "@/state/auth";
import { useClock } from "@/state/clock";
import { useInstallPrompt } from "@/state/install";
import { useRoom } from "@/state/room";
import { useSyncStatus } from "@/state/sync";
import { toast, toastError } from "@/state/toasts";

function Sheet({ title, children }: { title: string; children: React.ReactNode }) {
  return <section aria-label={title} className="sheet grain p-5"><h2 className="mb-3 text-xl font-bold">{title}</h2>{children}</section>;
}

export function SettingsView() {
  const { preferences, repo } = useRoom();
  const update = (patch: Parameters<typeof repo.updatePreferences>[0]) => void repo.updatePreferences(patch).catch(toastError);
  return (
    <>
      <PageHead title="Settings" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 md:px-6 md:py-6">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Sheet title="Your room">
              <Field label="What should we call you?">
                {(props) => <input {...props} className="field" maxLength={60} defaultValue={preferences.display_name} key={preferences.display_name} autoComplete="given-name" onBlur={(e) => update({ display_name: e.target.value.trim() })} />}
              </Field>
              <p className="mt-4 mb-1 text-sm font-semibold">Light</p>
              <Segmented name="theme" label="Light" value={preferences.theme} onChange={(theme) => update({ theme })} options={[{ value: "system", label: "Match device" }, { value: "light", label: "Daylight" }, { value: "dark", label: "Lamplight" }]} />
            </Sheet>
            <Sheet title="Focus timer">
              <TimerLengths preferences={preferences} />
              <hr className="my-3 border-line" />
              <Switch label="Start breaks by themselves" checked={preferences.auto_start_breaks} onChange={(auto_start_breaks) => update({ auto_start_breaks })} />
              <Switch label="Chime when time's up" checked={preferences.chime} onChange={(chime) => update({ chime })} />
            </Sheet>
          </div>
          <div className="space-y-4">
            <AccountSheet />
            <BackupSheet />
            <InstallSheet />
          </div>
        </div>
      </main>
    </>
  );
}

function AccountSheet() {
  const { account } = useAuth();
  const { scheduler, db, problems } = useRoom();
  const { state, lastSynced } = useSyncStatus();
  const [asking, setAsking] = useState<{ unsent: number } | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const when = lastSynced ? new Date(lastSynced).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
  const text = {
    starting: "Checking…", syncing: "Syncing…", synced: `Up to date as of ${when}.`,
    offline: "You're offline. Changes are saved on this device and will sync when you're back.",
    error: "Can't reach the server right now. Changes are saved on this device and we'll keep trying.",
    "signed-out": "Your sign-in has expired. Changes are saved on this device. Sign in to sync them.",
  }[state];

  const askSignOut = async () => {
    await scheduler.flush();
    let unsent = 0;
    for (const table of TABLES) unsent += await db.rows(table).where("_dirty").equals(1).count();
    setAsking({ unsent });
  };

  if (signingIn && state === "signed-out") return <Dialog title="Sign in to sync" onClose={() => setSigningIn(false)}><AuthForm /></Dialog>;

  return (
    <Sheet title="Account and sync">
      <p className="font-semibold break-all">{account?.email}</p>
      <p className="mt-1 text-sm text-ink-soft" role="status">{text}</p>
      {problems.length > 0 && (
        <div className="mt-3 rounded-xl border border-danger/50 p-3 text-sm">
          <p className="font-semibold">{problems.length} item{problems.length === 1 ? "" : "s"} couldn&rsquo;t be uploaded</p>
          <ul className="mt-1 list-disc pl-5">{problems.map((p) => <li key={p.table + p.id} className="break-words">{p.title}: {p.reason}</li>)}</ul>
          <p className="mt-1">They&rsquo;re safe on this device. Editing one tries again.</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {state === "signed-out"
          ? <Button variant="solid" onClick={() => setSigningIn(true)}>Sign in</Button>
          : <Button onClick={() => void scheduler.flush()} disabled={state === "syncing"}><RefreshCw size={17} aria-hidden /> Sync now</Button>}
        <Button onClick={() => void askSignOut()}><LogOut size={17} aria-hidden /> Sign out</Button>
      </div>
      {asking && (
        <Dialog
          title="Sign out of this device?" onClose={() => setAsking(null)}
          footer={<>
            <Button className="ml-auto" onClick={() => setAsking(null)}>Stay</Button>
            <Button variant="danger" onClick={() => { scheduler.stop(); void signOut(() => db.close()).catch(toastError); }}>{asking.unsent ? "Sign out and lose them" : "Sign out"}</Button>
          </>}
        >
          {asking.unsent
            ? <p><strong className="text-danger">{asking.unsent} change{asking.unsent === 1 ? " hasn't" : "s haven't"} reached the server.</strong> Signing out now would lose them. Stay and reconnect first, or download a backup.</p>
            : <p>Everything is saved to your account. This device&rsquo;s copy will be removed.</p>}
        </Dialog>
      )}
    </Sheet>
  );
}

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function BackupSheet() {
  const { db, tasks, scheduler } = useRoom();
  const { today } = useClock();
  const input = useRef<HTMLInputElement>(null);

  const restore = async (file: File) => {
    try {
      const { restored, kept } = await restoreBackup(db, await file.text());
      scheduler.request();
      toast(restored ? `Restored ${restored} item${restored === 1 ? "" : "s"}. ${kept} were already here.` : "Everything in that backup is already here.");
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <Sheet title="Backup">
      <p className="text-sm text-ink-soft">A backup holds your tasks, notes, history and settings. Restoring brings back what&rsquo;s missing and never overwrites newer work.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => void exportBackup(db).then((text) => download(`stillroom-${today}.json`, "application/json", text), toastError)}><Download size={17} aria-hidden /> Download backup</Button>
        <Button onClick={() => input.current?.click()}><Upload size={17} aria-hidden /> Restore</Button>
        <Button onClick={() => download(`stillroom-tasks-${today}.csv`, "text/csv", `\uFEFF${tasksToCsv(tasks)}`)}><FileSpreadsheet size={17} aria-hidden /> Tasks as CSV</Button>
      </div>
      <input
        ref={input} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void restore(file); }}
      />
    </Sheet>
  );
}

function InstallSheet() {
  const prompt = useInstallPrompt();
  return (
    <Sheet title="Install">
      <p className="text-sm text-ink-soft">
        {prompt
          ? "Keep Stillroom on your home screen or desktop, in its own window."
          : "If it isn't installed yet: on iPhone or iPad, open the Share menu and choose Add to Home Screen. In Chrome or Edge, use Install in the address bar or menu."}
      </p>
      {prompt && <Button variant="solid" className="mt-4" onClick={() => void prompt.prompt()}><Smartphone size={17} aria-hidden /> Install Stillroom</Button>}
    </Sheet>
  );
}
