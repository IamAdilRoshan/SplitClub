import { useEffect, useRef, useState, useCallback } from "react";
import { PartyChannelManager, type PresenceUser, type RealtimeEvent } from "@/lib/realtime";
import { saveBill, type Bill } from "@/lib/splitclub";
import { syncClaimToSupabase, updateBillLockInSupabase } from "@/lib/db";

export function usePartySync(
  code: string,
  bill: Bill | null,
  setBill: React.Dispatch<React.SetStateAction<Bill | null>>,
  userName: string,
  onRemoteNotification?: (message: string) => void,
) {
  const [presenceUsers, setPresenceUsers] = useState<PresenceUser[]>([]);
  const [isDeleted, setIsDeleted] = useState(false);
  const managerRef = useRef<PartyChannelManager | null>(null);
  const billRef = useRef<Bill | null>(bill);
  const setBillRef = useRef(setBill);
  const notifyRef = useRef(onRemoteNotification);

  useEffect(() => {
    billRef.current = bill;
    setBillRef.current = setBill;
    notifyRef.current = onRemoteNotification;
  }, [bill, setBill, onRemoteNotification]);

  useEffect(() => {
    if (!code) return;

    const manager = new PartyChannelManager(code);
    managerRef.current = manager;
    manager.connect({ name: userName });

    // Handle incoming events from other clients
    const unsubscribe = manager.subscribe((event: RealtimeEvent) => {
      if (event.type === "BILL_DELETED") {
        setIsDeleted(true);
        manager.disconnect();
      } else if (event.type === "BILL_UPDATED") {
        setBillRef.current(event.bill);
        saveBill(event.bill);
      } else if (event.type === "CLAIM_SLOT") {
        setBillRef.current((prev) => {
          if (!prev) return prev;
          const updatedItems = prev.items.map((item) => {
            if (item.id !== event.itemId) return item;
            const claims = [...item.claims];
            claims[event.slot] = event.name;
            return { ...item, claims };
          });
          const next = { ...prev, items: updatedItems };
          saveBill(next);
          return next;
        });

        if (event.name && event.name !== userName && notifyRef.current) {
          notifyRef.current(`${event.name} claimed a portion!`);
        }
      } else if (event.type === "TOGGLE_LOCK") {
        setBillRef.current((prev) => {
          if (!prev) return prev;
          const next = { ...prev, locked: event.locked };
          saveBill(next);
          return next;
        });
        if (notifyRef.current) {
          notifyRef.current(event.locked ? "Host locked claims." : "Host unlocked table.");
        }
      } else if (event.type === "REQUEST_STATE") {
        if (billRef.current) {
          manager.broadcast({ type: "SYNC_STATE", bill: billRef.current });
        }
      } else if (event.type === "SYNC_STATE") {
        if (!billRef.current) {
          setBillRef.current(event.bill);
          saveBill(event.bill);
        }
      }
    });

    const unsubscribePresence = manager.subscribePresence((users) => {
      setPresenceUsers(users);
    });

    let requestInterval: ReturnType<typeof setInterval> | null = null;
    if (!billRef.current) {
      manager.broadcast({ type: "REQUEST_STATE", guestName: userName });
      requestInterval = setInterval(() => {
        if (!billRef.current) {
          manager.broadcast({ type: "REQUEST_STATE", guestName: userName });
        } else if (requestInterval) {
          clearInterval(requestInterval);
        }
      }, 2000);
    }

    return () => {
      if (requestInterval) clearInterval(requestInterval);
      unsubscribe();
      unsubscribePresence();
      manager.disconnect();
    };
  }, [code, userName]);

  const toggleClaimItem = useCallback(
    (itemId: string, name: string) => {
      if (!billRef.current || billRef.current.locked || !name.trim()) return;

      const targetItem = billRef.current.items.find((item) => item.id === itemId);
      if (!targetItem) return;

      const currentClaims = targetItem.claims.filter((c): c is string => Boolean(c));
      const isCurrentlyClaimed = currentClaims.includes(name);

      const nextClaims = isCurrentlyClaimed
        ? currentClaims.filter((c) => c !== name)
        : [...currentClaims, name];

      const updatedItems = billRef.current.items.map((item) => {
        if (item.id !== itemId) return item;
        return { ...item, claims: nextClaims };
      });

      const nextBill: Bill = { ...billRef.current, items: updatedItems };
      setBill(nextBill);
      saveBill(nextBill);

      // Sync to Supabase Postgres DB & Broadcast channel
      syncClaimToSupabase(
        code,
        itemId,
        isCurrentlyClaimed ? null : name,
        isCurrentlyClaimed ? name : undefined,
      );

      managerRef.current?.broadcast({
        type: "BILL_UPDATED",
        bill: nextBill,
      });
    },
    [code, setBill],
  );

  const toggleLock = useCallback(() => {
    if (!billRef.current) return;
    const nextLocked = !billRef.current.locked;
    const nextBill: Bill = { ...billRef.current, locked: nextLocked };
    setBill(nextBill);
    saveBill(nextBill);

    // Sync to Supabase Postgres DB
    updateBillLockInSupabase(code, nextLocked);

    managerRef.current?.broadcast({
      type: "TOGGLE_LOCK",
      locked: nextLocked,
    });
    managerRef.current?.broadcast({
      type: "BILL_UPDATED",
      bill: nextBill,
    });
  }, [code, setBill]);

  const broadcastFullBill = useCallback(
    (newBill: Bill) => {
      setBill(newBill);
      saveBill(newBill);
      managerRef.current?.broadcast({
        type: "BILL_UPDATED",
        bill: newBill,
      });
    },
    [setBill],
  );

  const isClosed = isDeleted || bill?.status === "closed";

  return {
    presenceUsers,
    isDeleted,
    isClosed,
    toggleClaimItem,
    toggleLock,
    broadcastFullBill,
  };
}
