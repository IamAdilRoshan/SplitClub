import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { ArrowLeft, Sparkles, Utensils } from "lucide-react";
import { SettingsForm } from "@/components/settings-modal";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings & Profile — SplitClub" },
      { name: "description", content: "Manage your SplitClub display profile, persistent UPI ID, default tip, and dietary preferences." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const navigate = useNavigate();

  return (
    <main className="mx-auto w-full max-w-xl space-y-6 px-5 py-8 pb-32">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-neon transition"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Dashboard
      </Link>

      <header className="space-y-1 border-b border-border/60 pb-4">
        <div className="flex items-center gap-2">
          <Utensils className="h-6 w-6 text-neon" />
          <h1 className="text-3xl font-bold">User Settings &amp; Profile</h1>
        </div>
        <p className="text-xs text-muted-foreground">
          Configure your saved payee UPI VPA, avatar, tip presets, and dietary tags.
        </p>
      </header>

      <section className="glass-card p-6">
        <SettingsForm onSuccess={() => navigate({ to: "/" })} />
      </section>
    </main>
  );
}
