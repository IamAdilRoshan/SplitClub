import { MAX_RUPEES } from "@/lib/split";
import { fail } from "@/lib/fail";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { usualExpenses } from "@/lib/insights";
import { addExpense, deleteExpense, removeExpense, updateExpense } from "@/lib/profile";
import type { Expense } from "@/lib/types";
import { Button, Sheet } from "./kit";

/**
 * Log personal spend that didn’t come from a shared bill, or, given `editing`, fix one that was
 * added wrong: its amount and what it was for, or delete it.
 */
export function ExpenseSheet({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  editing?: Expense | undefined;
}) {
  const { user } = useAuth();
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [saving, setSaving] = useState(false);
  const { expenses } = useData();
  // From my own habits only: see usualExpenses.
  const usual = editing ? [] : usualExpenses(expenses);

  const save = async (value: number, label: string) => {
    if (!user) return;
    if (!(value > 0)) {
      fail("exp-amount", "Enter an amount above zero.");
      return;
    }
    if (value > MAX_RUPEES) return void fail("exp-amount", "That amount is too big. Check it.");
    setSaving(true);
    const fixed = { amount: Math.round(value * 100) / 100, note: label.trim().slice(0, 80) };
    try {
      if (editing) {
        await updateExpense(user.uid, editing.id, fixed);
        toast.success("Expense saved");
        onClose();
        return;
      }
      const id = await addExpense(user.uid, fixed.amount, fixed.note);
      // One tap can add from "Your usual", so a slip is one tap to take back.
      toast.success(`Added ₹${value} ${label ? `· ${label}` : ""}`, {
        duration: 10_000,
        closeButton: true,
        action: {
          label: "Undo",
          onClick: () =>
            void deleteExpense(user.uid, id).catch(() =>
              toast.error("Couldn’t undo that. Remove it from Money."),
            ),
        },
      });
      setAmount("");
      setNote("");
      onClose();
    } catch {
      toast.error("Couldn’t save that. Check your connection.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!user || !editing) return;
    setSaving(true);
    try {
      const undo = await removeExpense(user.uid, editing.id);
      onClose();
      toast.success("Expense deleted", {
        duration: Infinity,
        closeButton: true,
        action: {
          label: "Undo",
          onClick: () =>
            void undo().catch(() => toast.error("Couldn’t bring it back. Add it again.")),
        },
      });
    } catch {
      toast.error("Couldn’t delete that expense. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={editing ? "Edit expense" : "Add an expense"}>
      {usual.length > 0 && (
        <div className="mb-4">
          <p className="label">Your usual · tap to add</p>
          <div className="grid grid-cols-2 gap-2">
            {usual.map((u) => (
              <button
                key={u.note}
                type="button"
                disabled={saving}
                onClick={() => void save(u.amount, u.note)}
                className="pop pop-lav press flex min-h-14 flex-wrap items-center justify-between gap-2 px-4 py-2 text-left disabled:opacity-60"
              >
                <span className="max-w-full break-words text-sm font-semibold">{u.note}</span>
                <span className="num font-bold">₹{u.amount}</span>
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
        <div className="pop pop-lav px-5 pb-4 pt-4">
          <label className="block text-center text-sm" htmlFor="exp-amount">
            Amount (₹)
          </label>
          <input
            id="exp-amount"
            autoFocus
            inputMode="decimal"
            className="big-amount"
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
        <Button type="submit" block loading={saving}>
          {editing ? "Save" : "Add expense"}
        </Button>
        {editing && (
          <Button variant="danger" block disabled={saving} onClick={() => void remove()}>
            <Trash2 className="h-4 w-4" /> Delete expense
          </Button>
        )}
      </form>
    </Sheet>
  );
}
