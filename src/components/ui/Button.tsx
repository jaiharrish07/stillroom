import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { cx } from "@/lib/cx";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "solid" | "quiet" | "outline" | "danger" };

const VARIANTS = {
  solid: "bg-plum text-on-plum shadow-paper hover:brightness-110",
  quiet: "text-ink hover:bg-ink/8",
  outline: "border border-line bg-paper text-ink hover:border-ink-soft",
  danger: "border border-danger/50 text-danger hover:bg-danger/10",
};

export function Button({ variant = "outline", className, type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-[11px_13px_10px_14px] px-4 py-2 font-semibold transition active:translate-y-px disabled:opacity-50",
        VARIANTS[variant], className,
      )}
      {...props}
    />
  );
}

/** An icon on its own always needs a label. */
export function IconButton({ icon: Icon, label, className, size = 20, ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & { icon: LucideIcon; label: string; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx("inline-grid size-11 shrink-0 place-items-center rounded-xl transition hover:bg-ink/8 active:translate-y-px disabled:opacity-40", className)}
      {...props}
    >
      <Icon size={size} strokeWidth={1.9} aria-hidden />
    </button>
  );
}
