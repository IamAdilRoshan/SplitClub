import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { watchMyBills } from "@/lib/bills";
import { watchExpenses } from "@/lib/profile";
import type { Bill, Expense } from "@/lib/types";
import { useAuth } from "./AuthContext";

type Data = { bills: Bill[]; expenses: Expense[]; ready: boolean; error: string | null };

const DataContext = createContext<Data>({ bills: [], expenses: [], ready: false, error: null });

/** Live bills + last 12 months of personal expenses for the signed-in member. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { user, isMember } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setBills([]);
      setReady(false);
      return;
    }
    const unsub = watchMyBills(
      user.uid,
      (b) => {
        setBills(b);
        setReady(true);
        setError(null);
      },
      (e) => {
        setError(e.message);
        setReady(true);
      },
    );
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user || !isMember) {
      setExpenses([]);
      return;
    }
    const now = new Date();
    const since = new Date(now.getFullYear(), now.getMonth() - 11, 1).getTime();
    return watchExpenses(user.uid, since, setExpenses);
  }, [user, isMember]);

  return (
    <DataContext.Provider value={{ bills, expenses, ready, error }}>
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => useContext(DataContext);
