import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Camera, LogOut } from "lucide-react";
import { toast } from "sonner";
import { MemberShell } from "@/components/app-shell";
import { Avatar, Button, PageHeader, SectionTitle } from "@/components/kit";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { avatarFromFile, DEFAULT_BUDGET } from "@/lib/profile";
import { isUpi } from "@/lib/split";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — SplitClub" }] }),
  component: () => (
    <MemberShell>
      <ProfilePage />
    </MemberShell>
  ),
});

function ProfilePage() {
  const { user, profile, updateProfile, signOut } = useAuth();
  const [name, setName] = useState("");
  const [upi, setUpi] = useState("");
  const [budget, setBudget] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.displayName);
    setUpi(profile.upi);
    setBudget(String(profile.monthlyBudget || DEFAULT_BUDGET));
  }, [profile]);

  const dirty =
    profile !== null &&
    (name !== profile.displayName ||
      upi !== profile.upi ||
      Number(budget) !== (profile.monthlyBudget || DEFAULT_BUDGET));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Add your name.");
      return;
    }
    if (upi.trim() && !isUpi(upi)) {
      toast.error("That UPI ID doesn't look right (name@bank).");
      return;
    }
    const cap = Number(budget);
    if (!(cap > 0)) {
      toast.error("Set a monthly budget above zero.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        displayName: name.trim().slice(0, 40),
        upi: upi.trim(),
        monthlyBudget: Math.round(cap),
      });
      toast.success("Saved");
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      await updateProfile({ avatar: await avatarFromFile(file) });
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <PageHeader title="Profile" />
      <div className="mb-6 flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="relative rounded-full"
          aria-label="Change profile photo"
          disabled={uploading}
        >
          <Avatar name={name || "?"} src={profile?.avatar} size={64} />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
            <Camera className="h-3 w-3" />
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{profile?.displayName || "Your name"}</p>
          <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
        </div>
      </div>

      <form onSubmit={save} className="space-y-6">
        <section>
          <SectionTitle>Details</SectionTitle>
          <div className="card space-y-4 p-4">
            <div>
              <label className="label" htmlFor="p-name">
                Name
              </label>
              <input
                id="p-name"
                className="field"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="p-upi">
                UPI ID
              </label>
              <input
                id="p-upi"
                className="field"
                placeholder="name@okhdfcbank"
                autoCapitalize="none"
                autoCorrect="off"
                value={upi}
                onChange={(e) => setUpi(e.target.value)}
              />
              <p className="mt-1.5 text-sm text-muted-foreground">
                Friends pay you here when you host a bill.
              </p>
            </div>
            <div>
              <label className="label" htmlFor="p-budget">
                Monthly budget (₹)
              </label>
              <input
                id="p-budget"
                className="field num"
                inputMode="numeric"
                value={budget}
                onChange={(e) => setBudget(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          </div>
        </section>
        <Button type="submit" block loading={saving} disabled={!dirty}>
          Save changes
        </Button>
      </form>

      <Button
        variant="ghost"
        block
        className="mt-8"
        onClick={() => {
          void signOut().catch((e: unknown) => toast.error(authErrorMessage(e)));
        }}
      >
        <LogOut className="h-4 w-4" /> Sign out
      </Button>
    </div>
  );
}
