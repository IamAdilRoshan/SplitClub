import { useState } from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { sendReminder } from "@/lib/friends";
import { r2 } from "@/lib/split";
import { reminderLink, type FriendBalance } from "@/lib/insights";
import { Button, buttonClass } from "./kit";

/** Friends with an account can be reminded inside the app; WhatsApp works for everyone. */
export function Remind({ friend }: { friend: FriendBalance }) {
  const { user, profile } = useAuth();
  const [sent, setSent] = useState(false);
  const account = !/^(n_|offline_)/.test(friend.key);
  const myName = profile?.displayName ?? "A friend";

  const inApp = async () => {
    try {
      await sendReminder({
        from: user!.uid,
        to: friend.key,
        fromName: myName,
        amount: r2(friend.net),
      });
      setSent(true);
      toast.success(`${friend.name} will see it when they open SplitClub`);
    } catch {
      toast.error(`Couldn’t send it. ${friend.name} has to be your friend in the app.`);
    }
  };

  return (
    <div className="space-y-2">
      {account && (
        <Button block disabled={sent} onClick={() => void inApp()}>
          <Bell className="h-4 w-4" /> {sent ? "Reminder sent" : "Remind in the app"}
        </Button>
      )}
      <a
        href={reminderLink(friend, myName)}
        target="_blank"
        rel="noreferrer"
        className={`${buttonClass(account ? "secondary" : "primary")} flex w-full justify-center`}
      >
        Remind on WhatsApp
      </a>
    </div>
  );
}
