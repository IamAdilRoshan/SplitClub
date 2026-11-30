import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { addExpense } from "@/lib/profile";
import { Button, Sheet } from "./kit";

const QUICK = [
  { note: "Chai", amount: 20 },
  { note: "Auto", amount: 50 },
  { note: "Snacks", amount: 60 },
  { note: "Lunch", amount: 150 },
];

/** Log personal spend that didn't come from a shared bill. */
export function ExpenseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (value: number, label: string) => {
    if (!user) return;
    if (!(value > 0)) {
      toast.error("Enter an amount above zero.");
      return;
    }
    setSaving(true);
    try {
      await addExpense(user.uid, Math.round(value * 100) / 100, label.trim().slice(0, 80));
      toast.success(`Added ₹${value} ${label ? `· ${label}` : ""}`);
      setAmount("");
      setNote("");
      onClose();
    } catch {
      toast.error("Couldn't save that. Check your connection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add an expense">
      <div className="mb-4 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q.note}
            type="button"
            disabled={saving}
            onClick={() => save(q.amount, q.note)}
            className="h-9 rounded-full border border-border px-3.5 text-sm hover:bg-secondary"
          >
            {q.note} · ₹{q.amount}
          </button>
        ))}
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save(Number(amount), note);
        }}
      >
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <div>
            <label className="label" htmlFor="exp-amount">
              Amount (₹)
            </label>
            <input
              id="exp-amount"
              inputMode="decimal"
              className="field num"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            />
          </div>
          <div>
            <label className="label" htmlFor="exp-note">
              What for
            </label>
            <input
              id="exp-note"
              className="field"
              placeholder="Groceries"
              maxLength={80}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        <Button type="submit" block loading={saving}>
          Add expense
        </Button>
      </form>
    </Sheet>
  );
}
