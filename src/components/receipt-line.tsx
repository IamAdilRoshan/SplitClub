import { useState, type FormEvent } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/kit";
import { inr } from "@/lib/split";
import type { Item } from "@/lib/types";

/** A line’s name and price on the new receipt. Tap it to fix a misread. */
export function ReceiptLine({
  item,
  editing,
  onEdit,
  onSave,
}: {
  item: Item;
  editing: boolean;
  onEdit: () => void;
  onSave: (name: string, price: string) => void;
}) {
  if (editing) return <LineForm item={item} onSave={onSave} />;
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={
        item.name
          ? `Fix ${item.name}, ${inr(item.price)}`
          : `Type a name for the ${inr(item.price)} line`
      }
      className="flex min-h-12 w-full flex-wrap items-center gap-2 text-left max-[359px]:gap-1"
    >
      {item.name ? (
        <span className="max-w-full break-words py-1 font-semibold">{item.name}</span>
      ) : (
        // A price read without its name (handwriting): plainly asking to be filled in.
        <span className="rounded-full border-2 border-dashed border-ink px-3 py-1 text-sm font-semibold">
          Add a name
        </span>
      )}
      <span
        aria-hidden
        // Narrow phones give the room to the name instead.
        className="min-w-4 flex-1 border-b-2 border-dotted border-ink/30 max-[359px]:min-w-0"
      />
      {/* Price and pencil move together when the name needs the line. */}
      <span className="ml-auto flex shrink-0 items-center gap-2">
        <span className="num shrink-0 font-semibold">{inr(item.price)}</span>
        <Pencil aria-hidden className="h-3.5 w-3.5 shrink-0 opacity-60 max-[359px]:hidden" />
      </span>
    </button>
  );
}

function LineForm({ item, onSave }: { item: Item; onSave: (name: string, price: string) => void }) {
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState(String(item.price));
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(name, price);
  };
  return (
    <form onSubmit={save} className="grid grid-cols-[2fr_1fr_auto] gap-2">
      <input
        aria-label="Item name"
        className="field"
        placeholder="Item name"
        maxLength={60}
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        aria-label="Price in rupees"
        className="field num"
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))}
      />
      <Button type="submit">Done</Button>
    </form>
  );
}
