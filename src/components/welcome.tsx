import { lazy, Suspense } from "react";

const KEY = "splitclub-welcomed";

// Seen once per device, so its drawings load only then.
const loadIntro = () => import("./seal-intro");
const SealIntro = lazy(loadIntro);

/** Shown once per device, before the first sign-in. */
export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true; // storage blocked: don’t trap people in the walkthrough
  }
}

if (typeof window !== "undefined" && !hasSeenWelcome()) void loadIntro().catch(() => {});

function markSeen() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Storage blocked: it shows again next time.
  }
}

/** The seal’s intro. `onCovered`: the screen is all lime, so sign-in can go in behind it. */
export function Welcome({ onCovered, onDone }: { onCovered: () => void; onDone: () => void }) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[47] bg-[#b594fc]" />}>
      <SealIntro
        onSkip={() => {
          markSeen();
          onDone();
        }}
        onCovered={() => {
          markSeen();
          onCovered();
        }}
        onDone={onDone}
      />
    </Suspense>
  );
}
