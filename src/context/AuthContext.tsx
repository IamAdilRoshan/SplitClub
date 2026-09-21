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
    try {
      const local = getProfile();
      const userMeta = (currentUser.user_metadata || {}) as Record<string, string | undefined>;
      const metaName =
        userMeta["full_name"] || userMeta["name"] || currentUser.email?.split("@")[0] || "";
      const metaAvatar = userMeta["avatar_url"] || "";

      let fetchedProfile: UserProfile = {
        id: currentUser.id,
        email: currentUser.email || "",
        displayName: local.name || metaName,
        avatarUrl: local.avatarUrl || metaAvatar,
        upiId: local.upi || "",
        monthlyCap: local.monthlyCap || 6000,
        defaultTipPercent: local.defaultTipPercent || 0,
        roundingEnabled: local.roundingEnabled ?? true,
        defaultSplitMode: local.defaultSplitMode ?? "itemized",
      };

      // Query profiles table directly on mount/signin
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .single();

      if (error && error.code !== "PGRST116") {
        console.error("Supabase profile fetch error:", error);
      }

      if (data && !error) {
        fetchedProfile = {
          id: currentUser.id,
          email: currentUser.email || "",
          displayName: data.full_name || data.display_name || metaName,
          avatarUrl: data.avatar_url || metaAvatar || local.avatarUrl,
          upiId: data.upi_vpa || data.upi_id || local.upi || "",
          monthlyCap: data.monthly_budget
            ? Number(data.monthly_budget)
            : data.monthly_cap
              ? Number(data.monthly_cap)
              : local.monthlyCap || 6000,
          defaultTipPercent:
            typeof data.default_tip_percent === "number"
              ? data.default_tip_percent
              : local.defaultTipPercent || 0,
          roundingEnabled:
            typeof data.rounding_enabled === "boolean"
              ? data.rounding_enabled
              : local.roundingEnabled ?? true,
          defaultSplitMode:
            data.split_preference || data.default_split_mode || local.defaultSplitMode || "itemized",
        };
      } else {
        // Fallback sync: if no row exists in profiles, insert initial record
        try {
          await supabase.from("profiles").upsert({
            id: currentUser.id,
            display_name: metaName,
            full_name: metaName,
            avatar_url: metaAvatar,
            upi_id: local.upi || undefined,
            upi_vpa: local.upi || undefined,
            monthly_cap: local.monthlyCap || 6000,
            monthly_budget: local.monthlyCap || 6000,
            updated_at: new Date().toISOString(),
          });
        } catch (upsertErr) {
          console.error("Supabase profile initial upsert error:", upsertErr);
        }
      }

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
    } catch (err) {
      console.error("Profile sync exception:", err);
      /* fallback to local storage */
      const local = getProfile();
      const fallbackProfile: UserProfile = {
        id: currentUser.id,
        email: currentUser.email || "",
        displayName: local.name || currentUser.email?.split("@")[0] || "User",
        monthlyCap: local.monthlyCap || 6000,
        avatarUrl: local.avatarUrl,
        defaultTipPercent: local.defaultTipPercent || 0,
        roundingEnabled: local.roundingEnabled ?? true,
        defaultSplitMode: local.defaultSplitMode ?? "itemized",
        ...(local.upi ? { upiId: local.upi } : {}),
      };
      setProfile(fallbackProfile);
    } finally {
      setLoading(false);
    }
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
      const payload: Record<string, unknown> = {
        id: user.id,
        display_name: updated.displayName,
        full_name: updated.displayName,
        avatar_url: updated.avatarUrl,
        upi_id: updated.upiId,
        upi_vpa: updated.upiId,
        monthly_cap: updated.monthlyCap,
        monthly_budget: updated.monthlyCap,
        default_split_mode: updated.defaultSplitMode,
        split_preference: updated.defaultSplitMode,
        default_tip_percent: updated.defaultTipPercent,
        rounding_enabled: updated.roundingEnabled,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase.from("profiles").upsert(payload);
      if (error) {
        console.error("Supabase profile save error:", error);
        // Retry with core standard columns if any custom schema column missing
        const fallbackPayload = {
          id: user.id,
          display_name: updated.displayName,
          avatar_url: updated.avatarUrl,
          upi_id: updated.upiId,
          monthly_cap: updated.monthlyCap,
          updated_at: new Date().toISOString(),
        };
        const { error: fallbackErr } = await supabase.from("profiles").upsert(fallbackPayload);
        if (fallbackErr) {
          console.error("Supabase profile fallback save error:", fallbackErr);
          throw new Error(fallbackErr.message || "Failed to save profile in database");
        }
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
