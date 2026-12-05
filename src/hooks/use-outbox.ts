import { useEffect, useState, useSyncExternalStore } from "react";
import { GRACE, onOutbox, readOutbox, stillWaiting, type Queued } from "@/lib/outbox";

const NONE: Queued[] = [];

export function useOnline(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener("online", changed);
      window.addEventListener("offline", changed);
      return () => {
        window.removeEventListener("online", changed);
        window.removeEventListener("offline", changed);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** My trip expenses that haven't reached the server (`waiting`), or never will (`failed`). */
export function useOutbox(uid: string) {
  const list = useSyncExternalStore(
    onOutbox,
    () => readOutbox(uid),
    () => NONE,
  );
  const online = useOnline();
  const waiting = stillWaiting(list, Date.now(), online);
  // One too young to show yet: look again once it isn't.
  const young = list.filter((q) => !q.failed).length > waiting.length;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!young) return;
    const id = setTimeout(() => setTick((n) => n + 1), GRACE);
    return () => clearTimeout(id);
  });
  return { waiting, failed: list.filter((q) => q.failed), online };
}
