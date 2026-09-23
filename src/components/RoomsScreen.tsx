'use client';

import React, { useState, useEffect } from "react";
import { ArrowLeft, Plus, Hash, Users, Loader2, AlertCircle, Trash2, Receipt } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface RoomsScreenProps {
  onBack: () => void;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: () => void;
}

export function RoomsScreen({ onBack, onSelectRoom, onCreateRoom }: RoomsScreenProps) {
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadRooms() {
      try {
        setLoading(true);
        setFetchError(null);

        if (!supabase) {
          throw new Error("Supabase client not initialized");
        }

        // Attempt fetching from 'rooms' table, fallback to 'bills' if needed
        let { data, error } = await supabase
          .from("rooms")
          .select("*")
          .order("created_at", { ascending: false });

        if (error) {
          const { data: billsData, error: billsError } = await supabase
            .from("bills")
            .select("*")
            .order("created_at", { ascending: false });

          if (!billsError && billsData) {
            data = billsData;
            error = null;
          }
        }

        if (error) throw error;
        if (isMounted) setRooms(data || []);
      } catch (err: any) {
        console.error("Failed to load rooms:", err);
        if (isMounted) {
          setFetchError(err?.message || "Failed to load rooms");
          setRooms([]); // Fallback to empty array so page renders safely
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadRooms();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleDeleteRoom = async (e: React.MouseEvent, roomId: string) => {
    e.stopPropagation(); // Prevent card navigation
    if (!confirm("Are you sure you want to delete this room? All claimed items and settlements will be removed.")) return;

    try {
      if (supabase) {
        // 1. Delete associated claims/items first
        await supabase.from("claims").delete().eq("room_id", roomId);
        await supabase.from("room_items").delete().eq("room_id", roomId);
        await supabase.from("items").delete().eq("bill_id", roomId);

        // 2. Delete room record from potential tables
        await supabase.from("rooms").delete().eq("id", roomId);
        await supabase.from("bills").delete().eq("id", roomId);
        await supabase.from("rooms").delete().eq("room_code", roomId);
        await supabase.from("bills").delete().eq("room_code", roomId);
      }

      // 3. Update local state immediately
      setRooms((prev) => prev.filter((r) => r.id !== roomId && r.room_code !== roomId));
    } catch (err: any) {
      console.error("Failed to delete room:", err?.message || err);
      alert("Could not delete room. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 px-5 pt-8 pb-20 font-sans">
      {/* Header */}
      <header className="flex items-center justify-between mb-6">
        <button 
          onClick={onBack}
          type="button"
          className="h-10 w-10 flex items-center justify-center rounded-full bg-white/80 border border-white/90 shadow-sm transition hover:bg-slate-50 active:scale-95"
        >
          <ArrowLeft className="h-4 w-4 text-slate-700" />
        </button>
        <h1 className="text-base font-black">Split Rooms</h1>
        <div className="w-10" />
      </header>

      {/* Primary Top Actions */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <button
          type="button"
          onClick={onCreateRoom}
          className="flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] text-slate-950 font-bold shadow-sm active:scale-95 transition-transform"
        >
          <Plus className="h-4 w-4" />
          <span className="text-xs">Create Room</span>
        </button>
        <button
          type="button"
          onClick={() => {
            const code = prompt("Enter Room Code:");
            if (code) onSelectRoom(code.trim());
          }}
          className="flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-white/90 border border-slate-200/80 text-slate-700 font-bold shadow-sm active:scale-95 transition-transform"
        >
          <Hash className="h-4 w-4 text-slate-500" />
          <span className="text-xs">Join Code</span>
        </button>
      </div>

      {/* Rooms List / Skeleton / Soft Fallback */}
      {loading ? (
        <div className="flex flex-col items-center justify-center p-10 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-lime-600 mb-2" />
          <p className="text-xs font-semibold">Fetching active tables...</p>
        </div>
      ) : fetchError ? (
        <div className="rounded-3xl border border-amber-200/70 bg-amber-50/80 p-6 text-center backdrop-blur-xl shadow-sm">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 mb-2">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h3 className="text-xs font-bold text-slate-800">
            Unable to sync cloud rooms right now. Create a new room to get started.
          </h3>
          <p className="text-[10px] text-slate-400 mt-1">({fetchError})</p>
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-3xl border border-white/90 bg-white/80 p-8 text-center backdrop-blur-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
            <Users className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">No active rooms found</h3>
          <p className="text-xs text-slate-400 mt-1">Create a room or enter a room code above to start splitting.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rooms.map((room) => {
            const roomId = room.id || room.room_code || room.code;
            const codeDisplay = room.room_code || room.code || (room.id ? String(room.id).slice(0, 6) : "ROOM");
            const itemCount = Array.isArray(room.items) ? room.items.length : (room.item_count || 0);

            return (
              <div
                key={roomId}
                onClick={() => onSelectRoom(codeDisplay)}
                className="group rounded-3xl border border-white/90 bg-white/85 p-4 shadow-sm backdrop-blur-xl hover:shadow-md active:scale-98 transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                {/* Left: Receipt Icon Chip */}
                <div className="h-11 w-11 bg-lime-50 border border-lime-100 text-lime-700 p-2.5 rounded-2xl flex items-center justify-center shrink-0">
                  <Receipt className="h-5 w-5" />
                </div>

                {/* Middle: Title & Metadata */}
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-extrabold text-slate-900 truncate">
                    {room.restaurant_name || room.title || "Split Room"}
                  </h4>
                  <p className="text-xs text-slate-400 font-medium truncate mt-0.5">
                    #{codeDisplay.toUpperCase()} {itemCount > 0 ? `• ${itemCount} items` : ""}
                  </p>
                </div>

                {/* Right: Amount & Actions */}
                <div className="flex flex-col items-end justify-between shrink-0 gap-1.5">
                  <span className="text-sm font-extrabold text-slate-900 font-mono">
                    ₹{Number(room.total_bill ?? room.totalAmount ?? 0).toFixed(2)}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 uppercase tracking-wider">
                      {room.is_host ? "Host" : "Active"}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteRoom(e, roomId)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 active:scale-90 transition-all"
                      title="Delete Room"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default RoomsScreen;


