import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { addExpense } from "@/lib/profile";
import { Button, Sheet } from "./kit";

/** Log personal spend that didn't come from a shared bill. */
export function ExpenseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const { expenses } = useData();
  // My own last four distinct expenses (the list is newest first), to fill the form from.
  const recent = expenses
    .filter(
      (e, i) =>
        e.note && expenses.findIndex((x) => x.note.toLowerCase() === e.note.toLowerCase()) === i,
    )
    .slice(0, 4);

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
      {recent.length > 0 && (
        <div className="mb-4">
          <p className="label">Recent</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((e) => (
              <button
                key={e.id}
                type="button"
                disabled={saving}
                onClick={() => {
                  setAmount(String(e.amount));
                  setNote(e.note);
                }}
                className="h-9 rounded-full border border-border px-3.5 text-sm hover:bg-secondary"
              >
                {e.note} · ₹{e.amount}
              </button>
            ))}
          </div>
        </div>
      )}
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
