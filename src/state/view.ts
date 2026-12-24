"use client";

import { usePathname } from "next/navigation";
import { pathFor, VIEWS, type View } from "@/lib/views";

export function useView(): View {
  const name = usePathname().slice(1);
  return VIEWS.find((v) => v === name) ?? "desk";
}

/** Changes view without a server request, so it also works offline. */
export function goTo(view: View): void {
  if (window.location.pathname === pathFor(view)) return;
  window.history.pushState(null, "", pathFor(view));
  window.scrollTo(0, 0);
}
