import { textZoom } from "@/lib/utils";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, Check, ChevronDown, Database, Minus, Smartphone, Trash2 } from "lucide-react";
import { PageHeader, SectionTitle } from "@/components/kit";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy — SplitClub" }] }),
  component: Privacy,
});

// Keep all of this true: change it, and the date, whenever what the app stores or who can read
// it changes (see firestore.rules).
const UPDATED = "5 December 2026";

const GLANCE = [
  { tone: "pop-lav", title: "We keep", text: "Your account, bills, expenses and what you set up." },
  {
    tone: "pop-blue",
    title: "Others see",
    text: "Bills they have the code for, your avatar and the photo you share.",
  },
  { tone: "pop-lime", title: "We never", text: "Sell your data, show adverts or hold your money." },
];

/** [what, you, people on the bill, any other signed-in person who has the code or your name] */
const WHO: [string, boolean, boolean, boolean][] = [
  ["Bill items, names and shares", true, true, true],
  ["UPI ID on a bill", true, true, true],
  ["Your cartoon avatar", true, true, true],
  ["Name linked to your username", true, true, true],
  ["Profile photo, if you share it", true, true, true],
  ["Budget and expenses", true, false, false],
  ["Statement imports: date, amount and shop name", true, false, false],
  ["Requests and reminders (and whoever you send them to)", true, false, false],
  ["Friends and nicknames", true, false, false],
  ["Email address", true, false, false],
];

const MORE = [
  {
    icon: Database,
    tone: "#c6a6ff",
    title: "Everything that is saved",
    lines: [
      "Your sign-in (Google account or email address).",
      "Your name, username, UPI ID, monthly budget and the expenses you add.",
      "Bills: the place, items, prices, who joined, what they chose and what was paid.",
      "Friends you add and the private nicknames you give them.",
      "Your profile photo and cartoon avatar, if you add them. Others signed in to SplitClub can see the ones you share.",
    ],
  },
  {
    icon: Camera,
    tone: "#ffbd59",
    title: "Camera and payments",
    lines: [
      "Bill photos are read on your phone to fill in items. SplitClub does not upload them.",
      "The camera is also used to scan QR codes.",
      "Payments happen in your UPI app. SplitClub never holds or moves money.",
    ],
  },
  {
    icon: Smartphone,
    tone: "#8fa3ff",
    title: "Where it lives",
    lines: [
      "Data is stored with Google Firebase.",
      "A copy is kept on your device so the app works with weak signal. Signing out removes it, unless something is still waiting to be sent.",
    ],
  },
  {
    icon: Trash2,
    tone: "#ff7ac8",
    title: "Deleting your account",
    lines: [
      "Profile, then Delete account, removes your profile, username, expenses, photo, avatar, friends and the bills only you are on.",
      "Bills shared with other people stay, with your name and what you chose, because they may still need them to settle up.",
      "Bills you made with other people can’t be changed or marked paid after your account is gone.",
      "Before that, you can delete a bill you made, for everyone on it.",
    ],
  },
];

function Mark({ yes }: { yes: boolean }) {
  return (
    <span className="flex justify-center">
      {yes ? (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--c-lime)] text-ink">
          <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Yes" />
        </span>
      ) : (
        <Minus className="h-4 w-4 text-muted-foreground" aria-label="No" />
      )}
    </span>
  );
}

function Privacy() {
  return (
    <main className="mx-auto w-full max-w-md space-y-5 px-4 pb-12 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <PageHeader title="Privacy" back="/" />

      <section className="pop pop-lav relative !mt-10 p-5 pr-32 max-[359px]:pr-5 max-[359px]:pt-12">
        <img
          src="/seal/peace.webp"
          alt=""
          className="float pointer-events-none absolute -right-3 -top-9 w-36 max-[359px]:-top-12 max-[359px]:w-24"
        />
        <h2 className="text-2xl font-bold leading-tight">Your data, in plain words</h2>
        <p className="mt-2 text-xs">For people aged 18 and over. Last updated {UPDATED}</p>
      </section>

      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${6 * textZoom()}em), 1fr))`,
        }}
      >
        {GLANCE.map((g) => (
          <div key={g.title} className={`pop ${g.tone} p-3`}>
            <p className="text-sm font-bold">{g.title}</p>
            <p className="mt-1 text-xs leading-snug">{g.text}</p>
          </div>
        ))}
      </div>

      <section>
        <SectionTitle>Who can see what</SectionTitle>
        <div className="overflow-hidden rounded-[24px] bg-card px-3 py-2">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-muted-foreground">
                <th className="py-2 font-medium">
                  <span className="sr-only">What</span>
                </th>
                <th className="w-12 text-center font-medium">You</th>
                <th className="w-14 text-center font-medium">On the bill</th>
                <th className="w-14 text-center font-medium">Others</th>
              </tr>
            </thead>
            <tbody>
              {WHO.map(([what, me, bill, others]) => (
                <tr key={what} className="border-t border-border">
                  <th scope="row" className="py-2.5 pr-1 font-medium">
                    {what}
                  </th>
                  <td>
                    <Mark yes={me} />
                  </td>
                  <td>
                    <Mark yes={bill} />
                  </td>
                  <td>
                    <Mark yes={others} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 px-1 text-xs text-muted-foreground">
          Others means signed-in people who have the bill’s code or link (guests included), or who
          have an account and look up your username.
        </p>
      </section>

      <section className="space-y-2">
        {MORE.map((m) => (
          <details key={m.title} className="group rounded-[24px] bg-card">
            <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-3 [&::-webkit-details-marker]:hidden">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] text-ink"
                style={{ background: m.tone }}
              >
                <m.icon className="h-[18px] w-[18px]" />
              </span>
              <span className="flex-1 font-semibold">{m.title}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <ul className="space-y-2 px-4 pb-4 text-sm text-muted-foreground">
              {m.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </details>
        ))}
      </section>

      <section className="pop pop-pink p-4 text-sm">
        <p className="font-bold">Your controls</p>
        <p className="mt-1">
          Change your details, remove your photo or avatar, or delete your account.
        </p>
        <Link
          to="/profile"
          className="press mt-3 flex min-h-12 items-center justify-center rounded-full bg-button font-semibold text-primary-foreground"
        >
          Open my profile
        </Link>
        <p className="mt-3 text-xs">
          A contact address for privacy questions hasn’t been added yet.
        </p>
      </section>
    </main>
  );
}
