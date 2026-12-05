import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { watchMyBills, watchTripBills } from "@/lib/bills";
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
  ready: boolean;
  error: string | null;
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
  ready: false,
  error: null,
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

  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  useEffect(() => {
    if (!user || !isMember) {
      setMyTrips([]);
      return;
    }
    return watchMyTrips(user.uid, setMyTrips);
  }, [user, isMember]);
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
        (list) => setTripBills((all) => ({ ...all, [code]: list })),
        // Can't read them: drop the trip, so its bills still count one by one.
        () => setTripBills(({ [code]: _gone, ...rest }) => rest),
      ),
    );
    return () => stop.forEach((s) => s());
  }, [codes]);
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
        ready,
        error,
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
