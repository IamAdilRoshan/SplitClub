import React, { useState, useEffect } from "react";
import { ArrowLeft, User, ShieldCheck, QrCode, Save, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface ProfileProps {
  onBack: () => void;
}

export function ProfileScreen({ onBack }: ProfileProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [upiId, setUpiId] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        setLoading(true);
        // 1. Get current auth user safely
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
          setLoading(false);
          return;
        }

        setEmail(user.email ?? "");

        // 2. Fetch or initialize profile record
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        const meta = (user.user_metadata || {}) as Record<string, string | undefined>;
        const metaFullName = meta["full_name"] || meta["name"];

        if (profile) {
          setFullName(profile.full_name ?? profile.display_name ?? metaFullName ?? "");
          setUsername(profile.username ?? user.email?.split("@")[0] ?? "");
          setUpiId(profile.upi_id ?? profile.upi_vpa ?? "");
        } else {
          // Fallback defaults from auth metadata
          setFullName(metaFullName ?? "SplitClub Member");
          setUsername(user.email?.split("@")[0] ?? "member");
        }
      } catch (err) {
        console.error("Error fetching profile:", err);
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        alert("Please sign in to save profile changes.");
        return;
      }

      const updates = {
        id: user.id,
        full_name: fullName.trim(),
        display_name: fullName.trim(),
        username: username.toLowerCase().trim(),
        upi_id: upiId.trim(),
        upi_vpa: upiId.trim(),
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase.from("profiles").upsert(updates, { onConflict: "id" });
      if (error) throw error;
      alert("Profile updated successfully!");
    } catch (err: any) {
      console.error("Error saving profile:", err?.message || err);
      alert("Failed to save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-6 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-lime-600 mb-2" />
        <p className="text-xs font-semibold">Loading profile...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 px-5 pt-8 pb-16 font-sans">
      <header className="flex items-center justify-between mb-6">
        <button 
          onClick={onBack}
          type="button"
          className="h-10 w-10 flex items-center justify-center rounded-full bg-white/80 border border-white/90 shadow-sm transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4 text-slate-700" />
        </button>
        <h1 className="text-base font-black">Your Profile</h1>
        <div className="w-10" />
      </header>

      {/* User Card */}
      <div className="rounded-3xl border border-white/90 bg-white/85 p-5 shadow-sm backdrop-blur-xl mb-6 flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center text-xl shadow-md shrink-0">
          {fullName ? fullName.charAt(0).toUpperCase() : "U"}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold text-slate-900 truncate">{fullName || "User"}</h2>
          <p className="text-xs text-slate-400 truncate">@{username || "user"} • {email}</p>
        </div>
      </div>

      {/* Form Fields */}
      <div className="rounded-3xl border border-white/90 bg-white/85 p-5 shadow-sm backdrop-blur-xl space-y-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Full Name</label>
          <input 
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full bg-white/90 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-lime-300"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Username (@handle)</label>
          <input 
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full bg-white/90 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-lime-300"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Default Receiving UPI ID</label>
          <input 
            type="text"
            value={upiId}
            placeholder="e.g. name@okaxis"
            onChange={(e) => setUpiId(e.target.value)}
            className="w-full bg-white/90 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-lime-300 font-mono"
          />
          <p className="text-[10px] text-slate-400 mt-1">This UPI ID is auto-populated when hosting new bills.</p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-full mt-4 flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-[#A3E635] to-[#84CC16] text-slate-950 font-bold shadow-md active:scale-95 disabled:opacity-50 transition"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>Save Changes</span>
        </button>
      </div>
    </div>
  );
}

export default ProfileScreen;
