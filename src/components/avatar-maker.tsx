import { useState } from "react";
import { Ban, Pipette, Shuffle } from "lucide-react";
import {
  avatarSrc,
  DEFAULT_LOOK,
  lookCode,
  PARTS,
  randomLook,
  readLook,
  type Part,
} from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { Button } from "./kit";

const COLOURS: Part[] = ["skinColor", "hairColor", "clothesColor", "backgroundColor"];

/** Build a cartoon face: a big preview, one row of tabs, and every choice shown as it would look. */
export function AvatarMaker({
  code,
  saving,
  onSave,
}: {
  code?: string | undefined;
  saving?: boolean;
  /** `null` removes the avatar. */
  onSave: (code: string | null) => void;
}) {
  const [look, setLook] = useState(() => (code ? readLook(code) : DEFAULT_LOOK));
  const [tab, setTab] = useState<Part>("backgroundColor");
  const current = PARTS.find((p) => p.part === tab)!;

  return (
    <div className="space-y-3">
      <div className="pop pop-lav relative flex justify-center py-3">
        <img
          src={avatarSrc(lookCode(look))}
          alt="Your avatar so far"
          className="h-32 w-32 rounded-full ring-4 ring-[#101014]"
        />
        <button
          type="button"
          onClick={() => setLook(randomLook())}
          className="press absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-button text-primary-foreground"
          aria-label="Shuffle"
        >
          <Shuffle className="h-5 w-5" />
        </button>
      </div>
      <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5" role="tablist">
        {PARTS.map((p) => (
          <button
            key={p.part}
            type="button"
            role="tab"
            aria-selected={p.part === tab}
            onClick={() => setTab(p.part)}
            className={cn(
              "h-11 shrink-0 rounded-full px-4 text-sm font-medium",
              p.part === tab ? "bg-foreground text-background" : "bg-secondary",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div
        className="grid h-52 auto-rows-max grid-cols-4 content-start gap-2 overflow-y-auto p-1"
        role="tabpanel"
      >
        {current.values.map((v, i) => (
          <button
            key={v || "none"}
            type="button"
            aria-label={`${current.label} ${i + 1}`}
            aria-pressed={look[tab] === v}
            onClick={() => setLook({ ...look, [tab]: v })}
            className={cn(
              "press flex aspect-square items-center justify-center overflow-hidden rounded-[18px] bg-secondary",
              look[tab] === v && "ring-[3px] ring-primary",
            )}
          >
            {COLOURS.includes(tab) ? (
              <span
                className="h-9 w-9 rounded-full border border-input"
                style={{ background: `#${v}` }}
              />
            ) : !v && tab !== "top" ? (
              <Ban className="h-6 w-6 text-muted-foreground" />
            ) : (
              <img
                src={avatarSrc(lookCode({ ...look, [tab]: v }))}
                alt=""
                className="h-full w-full"
              />
            )}
          </button>
        ))}
        {tab === "backgroundColor" && (
          <label className="press relative flex aspect-square flex-col items-center justify-center gap-1 rounded-[18px] bg-secondary text-[11px] font-medium">
            <Pipette className="h-5 w-5" />
            Any colour
            <input
              type="color"
              aria-label="Mix any background colour"
              value={`#${look.backgroundColor}`}
              onChange={(e) => setLook({ ...look, backgroundColor: e.target.value.slice(1) })}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        )}
      </div>
      <Button block loading={saving ?? false} onClick={() => onSave(lookCode(look))}>
        Save avatar
      </Button>
      {code && (
        <Button variant="ghost" block onClick={() => onSave(null)}>
          Remove avatar
        </Button>
      )}
    </div>
  );
}
