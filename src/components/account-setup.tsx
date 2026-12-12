import { fail } from "@/lib/fail";
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { useDraft, useSavedDraft } from "@/hooks/use-draft";
import { saveDraft } from "@/lib/draft";
import {
  claimUsername,
  DEFAULT_BUDGET,
  HANDLE_RE,
  isHandleFree,
  suggestHandle,
} from "@/lib/profile";
import { isUpi } from "@/lib/split";
import { cn } from "@/lib/utils";
import { Button } from "./kit";

type Status = "idle" | "checking" | "free" | "taken" | "invalid" | "error";

/** One-time setup after the first sign-in: name, unique @username, UPI, budget. */
export function AccountSetup() {
  const { user, profile, signOut } = useAuth();
  const draftKey = `setup:${user?.uid}`;
  const saved = useSavedDraft<{ name: string; handle: string; upi: string; budget: string }>(
    draftKey,
  );
  const [name, setName] = useState(saved?.name ?? profile?.displayName ?? "");
  const [handle, setHandle] = useState(
    () => saved?.handle ?? suggestHandle(profile?.displayName ?? ""),
  );
  const [upi, setUpi] = useState(saved?.upi ?? profile?.upi ?? "");
  const [budget, setBudget] = useState(
    saved?.budget ?? String(profile?.monthlyBudget || DEFAULT_BUDGET),
  );
  useDraft(draftKey, { name, handle, upi, budget });
  const [check, setCheck] = useState<Status>("idle");
  const [saving, setSaving] = useState(false);
  // Their own word, asked once. Not saved in the draft, so it is always a fresh tick.
  const [adult, setAdult] = useState(false);
  const [checkError, setCheckError] = useState("");

  // Live availability, a moment after typing stops.
  useEffect(() => {
    if (!user || !handle) return setCheck("idle");
    if (!HANDLE_RE.test(handle)) return setCheck("invalid");
    setCheck("checking");
    let live = true;
    const t = setTimeout(() => {
      isHandleFree(handle, user.uid)
        .then((free) => live && setCheck(free ? "free" : "taken"))
        .catch((e: unknown) => {
          // Say why, instead of leaving Continue greyed out with no reason.
          if (!live) return;
          setCheckError(authErrorMessage(e));
          setCheck("error");
        });
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [handle, user]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!name.trim()) return void fail("s-name", "Add your name.");
    if (upi.trim() && !isUpi(upi))
      return void fail("s-upi", "Enter a valid UPI ID, like name@okhdfcbank.");
    const cap = Number(budget);
    if (!(cap > 0)) return void fail("s-budget", "Set a monthly budget above zero.");
    setSaving(true);
    try {
      await claimUsername(user.uid, handle, {
        displayName: name.trim().slice(0, 40),
        upi: upi.trim(),
        monthlyBudget: Math.round(cap),
      });
      saveDraft(draftKey, null);
      // The profile listener picks up the username and the shell lets you in.
    } catch (err) {
      toast.error(authErrorMessage(err));
      setSaving(false);
      // Someone may have just taken it.
      void isHandleFree(handle, user.uid).then((free) => !free && setCheck("taken"));
    }
  };

  const hint: Record<Status, { text: string; tone?: "ok" | "bad" }> = {
    idle: { text: "This is how friends find you. Letters, numbers and _." },
    checking: { text: "Checking…" },
    free: { text: `@${handle} is yours`, tone: "ok" },
    taken: { text: `@${handle} is taken. Try another.`, tone: "bad" },
    invalid: { text: "Use 3–20 lowercase letters, numbers or _.", tone: "bad" },
    error: { text: `Couldn’t check this username: ${checkError}`, tone: "bad" },
  };
  const h = hint[check];

  return (
    <main className="mx-auto w-full max-w-sm px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="pop pop-lav mx-auto flex h-40 w-40 items-center justify-center">
        <img
          src="/seal/planning.webp"
          alt=""
          className="float w-36 select-none"
          draggable={false}
        />
      </div>
      <h1 className="mt-6 text-center text-title font-semibold leading-tight">
        Set up your account
      </h1>
      <p className="mt-2 text-center text-muted-foreground">
        Takes ten seconds. You can change it later.
      </p>

      <form onSubmit={save} className="mt-8 space-y-5">
        <div>
          <label className="label" htmlFor="s-name">
            Name
          </label>
          <input
            id="s-name"
            className="field"
            maxLength={40}
            autoComplete="name"
            value={name}
            onChange={(e) => {
              const v = e.target.value;
              // Keep suggesting a handle from the name until the user types their own.
              if (handle === suggestHandle(name)) setHandle(suggestHandle(v));
              setName(v);
            }}
          />
        </div>

        <div>
          <label className="label" htmlFor="s-handle">
            Username
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
              @
            </span>
            <input
              id="s-handle"
              className="field pl-8 pr-10"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={20}
              value={handle}
              aria-describedby="s-handle-hint"
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              {check === "free" && <Check className="h-4 w-4 text-primary" />}
              {(check === "taken" || check === "invalid") && (
                <X className="h-4 w-4 text-destructive" />
              )}
            </span>
          </div>
          <p
            id="s-handle-hint"
            aria-live="polite"
            className={cn(
              "mt-1.5 text-sm",
              h.tone === "ok"
                ? "text-primary"
                : h.tone === "bad"
                  ? "text-destructive"
                  : "text-muted-foreground",
            )}
          >
            {h.text}
          </p>
        </div>

        <div>
          <label className="label" htmlFor="s-upi">
            UPI ID <span className="font-normal">(optional)</span>
          </label>
          <input
            id="s-upi"
            className="field"
            placeholder="name@okhdfcbank"
            autoCapitalize="none"
            autoCorrect="off"
            value={upi}
            onChange={(e) => setUpi(e.target.value)}
          />
          <p className="mt-1.5 text-sm text-muted-foreground">Needed when you pay a bill.</p>
        </div>

        <div>
          <label className="label" htmlFor="s-budget">
            Monthly budget (₹)
          </label>
          <input
            id="s-budget"
            className="field num"
            inputMode="numeric"
            value={budget}
            onChange={(e) => setBudget(e.target.value.replace(/[^0-9]/g, ""))}
          />
        </div>

        <label className="flex min-h-12 items-center gap-3 text-sm">
          <input
            type="checkbox"
            required
            className="h-6 w-6 shrink-0 accent-[var(--c-lav)]"
            checked={adult}
            onChange={(e) => setAdult(e.target.checked)}
          />
          I’m 18 or older
        </label>

        <Button
          type="submit"
          block
          loading={saving}
          disabled={check !== "free" || !name.trim() || !adult}
        >
          Continue
        </Button>
      </form>

      <button
        type="button"
        onClick={() => void signOut()}
        className="mx-auto mt-6 block text-sm text-muted-foreground hover:text-foreground"
      >
        Not you? Sign out
      </button>
    </main>
  );
}
