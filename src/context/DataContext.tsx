import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { watchMyBills, watchOutbox, watchTripBills } from "@/lib/bills";
import {
  finishRequest,
  watchReminders,
  watchRequests,
  type FriendRequest,
  type Reminder,
} from "@/lib/friends";
import { watchExpenses } from "@/lib/profile";
import { watchMyTrips } from "@/lib/trips";
import type { Bill, Expense, Trip, TripView } from "@/lib/types";
import { useAuth } from "./AuthContext";

type Data = {
  bills: Bill[];
  expenses: Expense[];
  /** The first list of my expenses has arrived, so an empty one means none. */
  expensesIn: boolean;
  ready: boolean;
  /** Something didn’t load: what’s on screen may be missing things. */
  problem: "failed" | "unreachable" | null;
  retry: () => void;
  /** Friend requests waiting for my answer, and mine waiting for theirs. */
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  reminders: Reminder[];
  /** My trip rooms, each with every bill in it. Only trips whose bills have arrived. */
  trips: TripView[];
  /** When I last looked at the bell, and a way to say I just have. */
  seen: number;
  markSeen: () => void;
};

const DataContext = createContext<Data>({
  bills: [],
  expenses: [],
  expensesIn: false,
  ready: false,
  problem: null,
  retry: () => {},
  incoming: [],
  outgoing: [],
  reminders: [],
  trips: [],
  seen: 0,
  markSeen: () => {},
});

/** Live bills + last 12 months of personal expenses for the signed-in member. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { user, isMember } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [received, setReceived] = useState(false);
  // What failed to load, by name. A listener that fails stops, so Retry starts them all again.
  const [failed, setFailed] = useState<string[]>([]);
  const note = useCallback((what: string, bad: boolean) => {
    setFailed((f) =>
      bad === f.includes(what) ? f : bad ? [...f, what] : f.filter((x) => x !== what),
    );
  }, []);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setFailed([]);
    setAttempt((n) => n + 1);
  }, []);
  // Nothing saved here and no word from the server. Given a few seconds before saying so.
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!unconfirmed) return;
    const id = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(id);
  }, [unconfirmed, attempt]);

  useEffect(() => {
    if (!user) {
      setBills([]);
      setReceived(false);
      setUnconfirmed(false);
      return;
    }
    return watchMyBills(
      user.uid,
      (b, waiting) => {
        setBills(b);
        setReceived(true);
        setUnconfirmed(waiting);
        note("bills", false);
      },
      () => {
        setReceived(true);
        setUnconfirmed(false);
        note("bills", true);
      },
    );
  }, [user, attempt, note]);
  // An empty phone copy isn’t an answer yet, so lists keep waiting rather than say "none".
  const ready = received && (!unconfirmed || slow);

  const [expensesIn, setExpensesIn] = useState(false);
  useEffect(() => {
    setExpensesIn(false);
    if (!user || !isMember) {
      setExpenses([]);
      return;
    }
    const now = new Date();
    const since = new Date(now.getFullYear(), now.getMonth() - 11, 1).getTime();
    return watchExpenses(
      user.uid,
      since,
      (list) => {
        setExpenses(list);
        setExpensesIn(true);
        note("expenses", false);
      },
      () => note("expenses", true),
    );
  }, [user, isMember, attempt, note]);

  const [requests, setRequests] = useState<[FriendRequest[], FriendRequest[]]>([[], []]);
  useEffect(() => {
    if (!user || !isMember) {
      setRequests([[], []]);
      return;
    }
    return watchRequests(user.uid, (incoming, outgoing) => {
      // Someone accepted: add them on my side too. Harmless to repeat if it fails.
      for (const r of outgoing) if (r.status === "accepted") void finishRequest(r).catch(() => {});
      setRequests([incoming, outgoing.filter((r) => !r.status)]);
    });
  }, [user, isMember]);
  const [incoming, outgoing] = requests;
  const [reminders, setReminders] = useState<Reminder[]>([]);
  useEffect(() => {
    if (!user || !isMember) {
      setReminders([]);
      return;
    }
    return watchReminders(user.uid, setReminders);
  }, [user, isMember]);

  // Expenses added with no signal, in case the app closed before the server answered.
  useEffect(() => {
    if (!user || !isMember) return;
    return watchOutbox(user.uid);
  }, [user, isMember]);

  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  useEffect(() => {
    if (!user || !isMember) {
      setMyTrips([]);
      return;
    }
    return watchMyTrips(
      user.uid,
      (list) => {
        setMyTrips(list);
        note("trips", false);
      },
      () => note("trips", true),
    );
  }, [user, isMember, attempt, note]);
  const codes = myTrips.map((t) => t.code).join();
  const [tripBills, setTripBills] = useState<Record<string, Bill[]>>({});
  useEffect(() => {
    if (!codes) {
      setTripBills({});
      return;
    }
    const stop = codes.split(",").map((code) =>
      watchTripBills(
        code,
        (list) => {
          setTripBills((all) => ({ ...all, [code]: list }));
          note(code, false);
        },
        // Can’t read them: drop the trip, so its bills still count one by one.
        () => {
          setTripBills(({ [code]: _gone, ...rest }) => rest);
          note(code, true);
        },
      ),
    );
    return () => stop.forEach((s) => s());
  }, [codes, attempt, note]);
  const trips = useMemo(
    () =>
      myTrips.flatMap((trip) => {
        const list = tripBills[trip.code];
        return list ? [{ trip, bills: list }] : [];
      }),
    [myTrips, tripBills],
  );

  const seenKey = `splitclub:bell:${user?.uid}`;
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    try {
      setSeen(Number(localStorage.getItem(seenKey)) || 0);
    } catch {
      // Storage blocked: everything reads as new.
    }
  }, [seenKey]);
  const markSeen = useCallback(() => {
    const now = Date.now();
    setSeen(now);
    try {
      localStorage.setItem(seenKey, String(now));
    } catch {
      // Storage blocked: remembered until the app closes.
    }
  }, [seenKey]);

  return (
    <DataContext.Provider
      value={{
        bills,
        expenses,
        expensesIn,
        ready,
        problem: failed.length ? "failed" : unconfirmed && slow ? "unreachable" : null,
        retry,
        incoming,
        outgoing,
        reminders,
        trips,
        seen,
        markSeen,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => useContext(DataContext);
