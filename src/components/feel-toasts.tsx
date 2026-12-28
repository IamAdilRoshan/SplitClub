import { useEffect, useRef } from "react";
import { useSonner } from "sonner";
import { haptic } from "@/lib/haptics";

/** Good and bad news is felt as its message appears, wherever in the app it came from. */
export function FeelToasts() {
  const { toasts } = useSonner();
  const last = useRef<string | number | undefined>(undefined);
  const newest = toasts[0];
  useEffect(() => {
    if (!newest || newest.id === last.current) return;
    last.current = newest.id;
    if (newest.type === "success" || newest.type === "error") haptic(newest.type);
  }, [newest]);
  return null;
}
