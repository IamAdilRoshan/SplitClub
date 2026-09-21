import React, { createContext, useContext, useEffect, useState } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { getProfile, saveProfile as saveLocalProfile } from "@/lib/splitclub";

export type UserProfile = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | undefined;
  upiId?: string | undefined;
  monthlyCap?: number | undefined;
  defaultTipPercent?: number | undefined;
  roundingEnabled?: boolean | undefined;
  defaultSplitMode?: "itemized" | "equal" | undefined;
};

type AuthContextType = {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  sendMagicLink: (email: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  fetchProfile: (userId: string) => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
  uploadAvatarBlob: (blob: Blob) => Promise<string>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export async function upsertProfileRow(
  userId: string,
  data: {
    displayName: string;
    avatarUrl?: string;
    upiId?: string;
    monthlyCap?: number;
    defaultSplitMode?: string;
    defaultTipPercent?: number;
    roundingEnabled?: boolean;
  }
): Promise<{ error: Error | null }> {
  const now = new Date().toISOString();

  // Dual column mapping payload (both display_name and full_name)
  const fullPayload: Record<string, unknown> = {
    id: userId,
    full_name: data.displayName,
    display_name: data.displayName,
    avatar_url: data.avatarUrl || null,
    upi_vpa: data.upiId || null,
    upi_id: data.upiId || null,
    monthly_budget: data.monthlyCap || 6000,
    monthly_cap: data.monthlyCap || 6000,
    split_preference: data.defaultSplitMode || "itemized",
    default_split_mode: data.defaultSplitMode || "itemized",
    default_tip_percent: data.defaultTipPercent || 0,
    rounding_enabled: data.roundingEnabled ?? true,
    updated_at: now,
  };

  const { error: errPrimary } = await supabase.from("profiles").upsert(fullPayload);
  if (!errPrimary) return { error: null };

  // Variant A: full_name, upi_vpa, monthly_budget, split_preference
  const payloadA: Record<string, unknown> = {
    id: userId,
    full_name: data.displayName,
    avatar_url: data.avatarUrl || null,
    upi_vpa: data.upiId || null,
    monthly_budget: data.monthlyCap || 6000,
    split_preference: data.defaultSplitMode || "itemized",
    updated_at: now,
  };
  const { error: errA } = await supabase.from("profiles").upsert(payloadA);
  if (!errA) return { error: null };

  // Variant B: display_name, upi_id, monthly_cap, default_split_mode
  const payloadB: Record<string, unknown> = {
    id: userId,
    display_name: data.displayName,
    avatar_url: data.avatarUrl || null,
    upi_id: data.upiId || null,
    monthly_cap: data.monthlyCap || 6000,
    default_split_mode: data.defaultSplitMode || "itemized",
    updated_at: now,
  };
  const { error: errB } = await supabase.from("profiles").upsert(payloadB);
  if (!errB) return { error: null };

  // Variant C: Minimal full_name
  const payloadC: Record<string, unknown> = {
    id: userId,
    full_name: data.displayName,
    avatar_url: data.avatarUrl || null,
    updated_at: now,
  };
  const { error: errC } = await supabase.from("profiles").upsert(payloadC);
  if (!errC) return { error: null };

  // Variant D: Minimal display_name
  const payloadD: Record<string, unknown> = {
    id: userId,
    display_name: data.displayName,
    avatar_url: data.avatarUrl || null,
    updated_at: now,
  };
  const { error: errD } = await supabase.from("profiles").upsert(payloadD);
  if (!errD) return { error: null };

  return { error: (errA || errB || errC || errD || errPrimary) as Error };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("Profile fetch error:", error);
        return;
      }

      if (data) {
        const userMeta = (user?.user_metadata || {}) as Record<string, string | undefined>;
        const metaName =
          userMeta["full_name"] || userMeta["name"] || user?.email?.split("@")[0] || "";
        const metaAvatar = userMeta["avatar_url"] || "";

        const fetchedProfile: UserProfile = {
          id: data.id || userId,
          email: user?.email || data.email || "",
          displayName: data.full_name || data.display_name || metaName || "User",
          avatarUrl: data.avatar_url || metaAvatar || "",
          upiId: data.upi_vpa || data.upi_id || "",
          monthlyCap: data.monthly_budget
            ? Number(data.monthly_budget)
            : data.monthly_cap
              ? Number(data.monthly_cap)
              : 6000,
          defaultTipPercent:
            typeof data.default_tip_percent === "number" ? data.default_tip_percent : 0,
          roundingEnabled:
            typeof data.rounding_enabled === "boolean" ? data.rounding_enabled : true,
          defaultSplitMode:
            data.split_preference || data.default_split_mode || "itemized",
        };

        setProfile(fetchedProfile);
        saveLocalProfile({
          name: fetchedProfile.displayName,
          monthlyCap: fetchedProfile.monthlyCap || 6000,
          upi: fetchedProfile.upiId,
          avatarUrl: fetchedProfile.avatarUrl,
          defaultTipPercent: fetchedProfile.defaultTipPercent,
          roundingEnabled: fetchedProfile.roundingEnabled,
          defaultSplitMode: fetchedProfile.defaultSplitMode,
        });
      }
    } catch (err) {
      console.error("Profile fetch exception:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initial session fetch
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        setLoading(false);
      }
    });

    // Subscribe to Auth State Changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const syncProfile = async (currentUser: User) => {
    fetchProfile(currentUser.id);
  };

  const signInWithGoogle = async () => {
    const redirectUrl = typeof window !== "undefined" ? window.location.origin : undefined;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      ...(redirectUrl ? { options: { redirectTo: redirectUrl } } : {}),
    });
  };

  const sendMagicLink = async (email: string) => {
    const redirectUrl = typeof window !== "undefined" ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      ...(redirectUrl ? { options: { emailRedirectTo: redirectUrl } } : {}),
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  const updateProfile = async (data: Partial<UserProfile>) => {
    if (!profile) return;
    const updated: UserProfile = { ...profile, ...data };

    if (user) {
      const res = await upsertProfileRow(user.id, {
        displayName: updated.displayName,
        avatarUrl: updated.avatarUrl,
        upiId: updated.upiId,
        monthlyCap: updated.monthlyCap,
        defaultSplitMode: updated.defaultSplitMode,
        defaultTipPercent: updated.defaultTipPercent,
        roundingEnabled: updated.roundingEnabled,
      });

      if (res.error) {
        console.error("Supabase profile save error:", res.error);
        throw res.error;
      }
    }

    setProfile(updated);
    saveLocalProfile({
      name: updated.displayName,
      monthlyCap: updated.monthlyCap || 6000,
      upi: updated.upiId,
      avatarUrl: updated.avatarUrl,
      defaultTipPercent: updated.defaultTipPercent,
      roundingEnabled: updated.roundingEnabled,
      defaultSplitMode: updated.defaultSplitMode,
    });
  };

  const uploadAvatar = async (file: File): Promise<string> => {
    if (!user) throw new Error("You must be signed in to upload a profile picture.");
    const fileExt = file.name.split(".").pop() || "png";
    const path = `${user.id}/${Date.now()}.${fileExt}`;

    const { error: uploadErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true });

    if (uploadErr) {
      throw new Error(uploadErr.message || "Failed to upload avatar to Supabase storage.");
    }

    const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = publicUrlData.publicUrl;

    await updateProfile({ avatarUrl: publicUrl });
    return publicUrl;
  };

  const uploadAvatarBlob = async (blob: Blob): Promise<string> => {
    if (!user) throw new Error("You must be signed in to upload a profile picture.");
    const path = `${user.id}/${Date.now()}.jpg`;

    const { error: uploadErr } = await supabase.storage
      .from("avatars")
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });

    if (uploadErr) {
      throw new Error(uploadErr.message || "Failed to upload avatar to Supabase storage.");
    }

    const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = publicUrlData.publicUrl;

    try {
      await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl, updated_at: new Date().toISOString() })
        .eq("id", user.id);
    } catch {
      /* ignore DB missing errors */
    }

    await updateProfile({ avatarUrl: publicUrl });
    return publicUrl;
  };


  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        signInWithGoogle,
        sendMagicLink,
        signOut,
        fetchProfile,
        updateProfile,
        uploadAvatar,
        uploadAvatarBlob,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
