"use client";

import { AnimatePresence, motion } from "motion/react";
import { dismissToast, useToasts } from "@/state/toasts";

export function Toasts() {
  const toasts = useToasts();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-[14px_18px_13px_17px] bg-ink px-4 py-2 text-paper shadow-lift"
          >
            <span className="py-1">{toast.tone === "problem" && <strong>Problem: </strong>}{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-lg px-2 font-bold underline underline-offset-4 focus-visible:outline-paper"
                onClick={() => { toast.action!.run(); dismissToast(toast.id); }}
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
