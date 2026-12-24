"use client";

import { useState } from "react";
import { Logo } from "@/components/Logo";
import { WindowScene } from "@/components/scene/WindowScene";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { credentials } from "@/lib/domain/validation";
import { chooseNewPassword, requestPasswordReset, signIn, signUp } from "@/state/auth";

type Mode = "sign-in" | "sign-up" | "forgot" | "new-password";

const COPY: Record<Mode, { title: string; intro: string; button: string }> = {
  "sign-in": { title: "Welcome back", intro: "Your desk is just as you left it.", button: "Sign in" },
  "sign-up": { title: "Set up your room", intro: "One account keeps your laptop and phone in step.", button: "Create account" },
  forgot: { title: "Reset your password", intro: "We'll email you a link. Open it on this device.", button: "Send link" },
  "new-password": { title: "Choose a new password", intro: "Then you're back at your desk.", button: "Save password" },
};

export function AuthScreen({ choosingPassword }: { choosingPassword?: boolean }) {
  return (
    <div className="desk flex min-h-dvh flex-col">
      <WindowScene><p className="flex items-center gap-2 font-display text-2xl font-bold"><Logo size={34} />Stillroom</p></WindowScene>
      <main className="grid flex-1 place-items-start justify-center px-4 py-8 md:py-14">
        <div className="sheet grain w-full max-w-md p-6 md:p-8"><AuthForm choosingPassword={choosingPassword} /></div>
      </main>
    </div>
  );
}

export function AuthForm({ choosingPassword }: { choosingPassword?: boolean }) {
  const [mode, setMode] = useState<Mode>(choosingPassword ? "new-password" : "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];
  const needsEmail = mode !== "new-password";
  const needsPassword = mode !== "forgot";

  const change = (next: Mode) => { setMode(next); setErrors({}); setMessage(undefined); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (needsEmail) found.email = credentials.shape.email.safeParse(email).error?.issues[0].message;
    // Only new passwords have to meet the rules; an existing one is right or it isn't.
    if (mode === "sign-in" && !password) found.password = "Enter your password";
    else if (needsPassword && mode !== "sign-in") found.password = credentials.shape.password.safeParse(password).error?.issues[0].message;
    setErrors(found);
    setMessage(undefined);
    if (found.email || found.password) return;
    setBusy(true);
    try {
      if (mode === "sign-in") await signIn(email, password);
      else if (mode === "sign-up") {
        if (await signUp(email, password)) setMessage(`Almost there. Open the link we sent to ${email}, then sign in.`);
      } else if (mode === "forgot") {
        await requestPasswordReset(email);
        setMessage(`If ${email} has an account, a link is on its way.`);
      } else await chooseNewPassword(password);
    } catch (error) {
      setErrors({ form: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="text-2xl font-bold">{copy.title}</h1>
      <p className="mt-1 text-ink-soft">{copy.intro}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {needsEmail && (
          <Field label="Email" error={errors.email}>
            {(props) => <input {...props} type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value.trim())} />}
          </Field>
        )}
        {needsPassword && (
          <Field label="Password" error={errors.password} hint={mode === "sign-in" ? undefined : "At least 8 characters"}>
            {(props) => <input {...props} type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
        )}
        <div aria-live="polite">
          {errors.form && <p className="rounded-xl border border-danger/40 px-3 py-2 font-medium text-danger">{errors.form}</p>}
          {message && <p className="rounded-xl bg-sage px-3 py-2 font-medium">{message}</p>}
        </div>
        <Button type="submit" variant="solid" className="w-full" disabled={busy}>{busy ? "One moment…" : copy.button}</Button>
      </form>
      {mode !== "new-password" && (
        <div className="mt-4 flex flex-wrap justify-between gap-x-4">
          <Button variant="quiet" className="-mx-2 px-2 underline underline-offset-4" onClick={() => change(mode === "sign-in" ? "sign-up" : "sign-in")}>
            {mode === "sign-in" ? "Create an account" : "Sign in instead"}
          </Button>
          {mode === "sign-in" && <Button variant="quiet" className="-mx-2 px-2 underline underline-offset-4" onClick={() => change("forgot")}>Forgot password?</Button>}
        </div>
      )}
    </>
  );
}
