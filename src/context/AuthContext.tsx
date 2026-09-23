import React, { createContext, useContext, useEffect, useState } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { getProfile, saveProfile as saveLocalProfile } from "@/lib/splitclub";

export type UserProfile = {
  id: string;
  email: string;
  username?: string;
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

export type ProfileUpsertPayload = {
  username?: string;
  display_name?: string;
  full_name?: string;
  avatar_url?: string;
  upi_id?: string;
  upi_vpa?: string;
  monthly_budget?: number;
  split_preference?: string;
  [key: string]: any;
};

export async function upsertProfileRow(userId: string, payload: ProfileUpsertPayload) {
  try {
    return await supabase
      .from("profiles")
      .upsert({ id: userId, updated_at: new Date().toISOString(), ...payload }, { onConflict: "id" });
  } catch (err) {
    console.warn("Profile upsert rejection:", err);
    return { data: null, error: err as any };
  }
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
        console.warn("Profile fetch error:", error);
      }

      const userMeta = (user?.user_metadata || {}) as Record<string, string | undefined>;
      const metaName =
        userMeta?.["full_name"] || userMeta?.["name"] || user?.email?.split("@")?.[0] || "";
      const metaAvatar = userMeta?.["avatar_url"] || "";

      if (data) {
        const fetchedProfile: UserProfile = {
          id: data?.id || userId,
          email: user?.email || data?.email || "",
          username: data?.username || (user?.email ? `@${user.email.split("@")[0]}` : "@user"),
          displayName: data?.display_name || data?.full_name || metaName || "User",
          avatarUrl: data?.avatar_url || metaAvatar || "",
          upiId: data?.upi_id || data?.upi_vpa || "",
          monthlyCap: data?.monthly_budget
            ? Number(data.monthly_budget)
            : data?.monthly_cap
              ? Number(data.monthly_cap)
              : 6000,
          defaultTipPercent:
            typeof data?.default_tip_percent === "number" ? data.default_tip_percent : 0,
          roundingEnabled:
            typeof data?.rounding_enabled === "boolean" ? data.rounding_enabled : true,
          defaultSplitMode:
            data?.split_preference || data?.default_split_mode || "itemized",
        };

        setProfile(fetchedProfile);
      } else {
        // Fallback default profile if row doesn't exist yet
        const defaultProfile: UserProfile = {
          id: userId,
          email: user?.email || "",
          username: user?.email ? `@${user.email.split("@")[0]}` : "@user",
          displayName: metaName || "User",
          avatarUrl: metaAvatar || "",
          upiId: "",
          monthlyCap: 6000,
          defaultTipPercent: 0,
          roundingEnabled: true,
          defaultSplitMode: "itemized",
        };
        setProfile(defaultProfile);
      }
    } catch (err) {
      console.warn("Profile fetch exception:", err);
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
        display_name: updated.displayName,
        full_name: updated.displayName,
        avatar_url: updated.avatarUrl,
        upi_vpa: updated.upiId,
        monthly_budget: updated.monthlyCap,
        split_preference: updated.defaultSplitMode,
      } as any);

      if (res.error) {
        console.error("Supabase profile save error:", res.error);
        throw res.error;
      }
    }

    setProfile(updated);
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
