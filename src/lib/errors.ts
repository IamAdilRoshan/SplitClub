/** A failure in plain words, with what to do next. `code` is Firebase’s, when there is one. */
const TEXT: Record<string, string> = {
  "auth/popup-closed-by-user": "Sign-in was cancelled.",
  "auth/cancelled-popup-request": "Sign-in was cancelled.",
  "auth/popup-blocked": "Your browser blocked the sign-in popup. Allow popups and try again.",
  "auth/invalid-email": "That email address doesn’t look right.",
  "auth/network-request-failed": "No internet connection. Connect and try again.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "permission-denied":
    "SplitClub didn’t allow that. Close the app, open it again and retry. On someone else’s bill, ask them to do it.",
  unavailable: "Can’t reach SplitClub. Check your connection and try again.",
  "deadline-exceeded": "That took too long. Check your connection and try again.",
  "not-found": "That has been deleted. Go back and look again.",
  aborted: "Someone else changed it at the same moment. Try again.",
  "failed-precondition": "Someone else changed it at the same moment. Try again.",
  "resource-exhausted": "SplitClub has used up today’s free limit. Try again tomorrow.",
  unauthenticated: "You’ve been signed out. Sign in again.",
};

export function errorText(e: unknown): string {
  const { code, name, message } = (e ?? {}) as { code?: string; name?: string; message?: string };
  if (code && TEXT[code]) return TEXT[code]!;
  // Firebase’s own wording is for programmers; keep only the code, to report.
  if (name === "FirebaseError")
    return `That didn’t work. Check your connection and try again. (${code ?? "unknown"})`;
  return message || "That didn’t work. Try again.";
}
