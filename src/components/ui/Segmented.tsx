import { cx } from "@/lib/cx";

/** One choice from a few. Real radio buttons, so arrow keys work. */
export function Segmented<T extends string>({ name, label, value, options, onChange, className }: {
  name: string; label: string; value: T; options: { value: T; label: React.ReactNode }[]; onChange: (value: T) => void; className?: string;
}) {
  return (
    <fieldset className={cx("inline-flex rounded-xl border border-line bg-paper-dim p-1", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="flex-1 cursor-pointer">
          <input type="radio" name={name} className="peer sr-only" checked={option.value === value} onChange={() => onChange(option.value)} />
          <span className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm font-semibold whitespace-nowrap min-[380px]:px-3 text-ink-soft transition peer-checked:bg-paper peer-checked:text-ink peer-checked:shadow-paper peer-focus-visible:outline-2 peer-focus-visible:outline-plum">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
