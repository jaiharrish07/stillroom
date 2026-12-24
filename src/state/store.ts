import { useSyncExternalStore } from "react";

/** A tiny observable value for state that lives outside the React tree. */
export function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const get = () => value;
  return {
    get,
    set(next: T) {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    // Prerendered HTML always uses the initial value, so hydration matches.
    use: () => useSyncExternalStore(subscribe, get, () => initial),
  };
}
