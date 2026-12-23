import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SendHorizontal } from "lucide-react";
import { MemberShell } from "@/components/app-shell";
import { BottomFade } from "@/components/bottom-fade";
import { Button, PageHeader } from "@/components/kit";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { answer, suggestions, type AskData } from "@/lib/ask";
import { friendBalances } from "@/lib/insights";
import { DEFAULT_BUDGET } from "@/lib/profile";

export const Route = createFileRoute("/ask")({
  head: () => ({ meta: [{ title: "Ask about your money — SplitClub" }] }),
  component: () => (
    <MemberShell back="/stats">
      <Ask />
    </MemberShell>
  ),
});

const bubble = "max-w-[85%] rounded-[22px] px-4 py-3 text-sm";

/** Questions about my own spending, answered on the phone from my bills and expenses. */
function Ask() {
  const { user, profile } = useAuth();
  const { bills, expenses, trips, ready } = useData();
  const [chat, setChat] = useState<{ id: number; q: string; a: string }[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const data = useMemo<AskData | null>(
    () =>
      user && {
        bills,
        expenses,
        uid: user.uid,
        budget: profile?.monthlyBudget || DEFAULT_BUDGET,
        friends: friendBalances(bills, user.uid, profile?.nicknames, profile?.friends, trips),
        trips,
      },
    [user, profile, bills, expenses, trips],
  );
  const chips = useMemo(() => (data ? suggestions(data) : []), [data]);
  if (!data) return null;

  const ask = (q: string) => {
    const question = q.trim().slice(0, 200);
    if (!question || !ready) return;
    setChat((c) => [...c, { id: Date.now(), q: question, a: answer(question, data) }]);
    setText("");
    // The newest answer and the buttons under it, above the question bar.
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end" }));
  };

  const Seal = ({ art }: { art: string }) => (
    <img src={`/seal/${art}.webp`} alt="" className="h-10 w-10 shrink-0 object-contain" />
  );

  return (
    <div className="pb-24">
      <PageHeader title="Ask about your money" back="/stats" />
      <div className="flex items-end gap-2">
        <Seal art="hi" />
        <p className={`${bubble} rounded-bl-md bg-card`}>
          Ask where your money goes, who owes you or what’s left of your budget. It’s worked out on
          this phone from your bills and expenses.
        </p>
      </div>
      <ol aria-live="polite" className="mt-4 space-y-4">
        {chat.map((m) => (
          <li key={m.id} className="space-y-2">
            <p
              className={`${bubble} ml-auto w-fit rounded-br-md bg-button text-primary-foreground`}
            >
              {m.q}
            </p>
            <div className="flex items-end gap-2">
              <Seal art="hmm" />
              <p className={`${bubble} rounded-bl-md bg-card`}>{m.a}</p>
            </div>
          </li>
        ))}
      </ol>
      <div ref={end} className="mt-4 flex flex-wrap gap-2">
        {chips.map((s) => (
          <button
            key={s}
            type="button"
            disabled={!ready}
            onClick={() => ask(s)}
            className="press min-h-12 rounded-full bg-secondary px-4 text-left text-sm font-medium disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="fixed inset-x-0 bottom-[var(--bar-shift,0px)] z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <BottomFade />
        <div className="relative mx-auto flex max-w-md gap-2">
          <input
            className="field min-w-0 flex-1"
            aria-label="Your question"
            placeholder="Ask about your spending"
            maxLength={200}
            enterKeyHint="send"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            type="submit"
            aria-label="Ask"
            disabled={!ready || !text.trim()}
            className="w-12 shrink-0 px-0"
          >
            <SendHorizontal className="h-5 w-5" />
          </Button>
        </div>
      </form>
    </div>
  );
}
