/** Kept out of client modules so the page can list its static addresses while building. */
export const VIEWS = ["desk", "week", "calendar", "focus", "history", "settings"] as const;
export type View = (typeof VIEWS)[number];

export const pathFor = (view: View): string => (view === "desk" ? "/" : `/${view}`);
