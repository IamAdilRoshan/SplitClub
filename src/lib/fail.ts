import { toast } from "sonner";

/** Say what’s wrong, and mark and focus the field it’s about until it’s edited. */
export function fail(id: string, message: string) {
  toast.error(message);
  const el = document.getElementById(id);
  if (!el) return;
  el.setAttribute("aria-invalid", "true");
  el.addEventListener("input", () => el.removeAttribute("aria-invalid"), { once: true });
  el.focus();
}
