import { useId } from "react";

interface ControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

/** Ties a label, control, hint and error together for screen readers. */
export function Field({ label, error, hint, children }: {
  label: string; error?: string; hint?: string; children: (props: ControlProps) => React.ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={error ? "mt-1 text-sm font-medium text-danger" : "mt-1 text-sm text-ink-soft"}>{note}</p>}
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-1">
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full border border-ink-soft/50 bg-paper-dim transition peer-checked:border-plum peer-checked:bg-plum peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum after:absolute after:top-[3px] after:left-[3px] after:size-5 after:rounded-full after:bg-ink-soft after:transition peer-checked:after:translate-x-5 peer-checked:after:bg-on-plum" />
    </label>
  );
}
