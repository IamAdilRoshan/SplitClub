import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { authErrorMessage } from "@/context/AuthContext";
import { openUpiApp, upiApps, type UpiApp } from "@/lib/upi";
import { inr } from "@/lib/split";
import { Button, buttonClass, Sheet } from "./kit";

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(`Couldn't copy. Here it is: ${text}`);
  }
}

/**
 * Pay a friend. Google Pay refuses payments to a person that another app has filled in ("exceeded
 * the bank limit", even for ₹1), so we hand over the UPI ID and amount and open the UPI app plain.
 */
export function UpiPay({ upi, amount, name }: { upi: string; amount: number; name: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [apps, setApps] = useState<UpiApp[] | null>(null);
  const native = Capacitor.isNativePlatform();
  const rupees = String(Math.round(amount * 100) / 100);
  const money = inr(amount, { decimals: amount % 1 !== 0 });

  useEffect(() => {
    if (open && apps === null) void upiApps().then(setApps, () => setApps([]));
  }, [open, apps]);

  const launch = async (app: UpiApp) => {
    await copy(upi, "UPI ID copied");
    try {
      await openUpiApp(app.id);
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}>
        Pay on UPI
      </button>
      <Sheet open={open} onClose={close} title={`Pay ${money} to ${name}`}>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Copy the UPI ID, paste it in your UPI app, type {money}, then come back and tap I've
            paid.
          </p>
          <p className="break-all rounded-[18px] bg-secondary px-4 py-3 text-center font-mono text-sm">
            {upi}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => void copy(upi, "UPI ID copied")}>
              Copy UPI ID
            </Button>
            <Button variant="secondary" onClick={() => void copy(rupees, "Amount copied")}>
              Copy {money}
            </Button>
          </div>
          {native ? (
            apps === null ? (
              <p className="text-sm text-muted-foreground">Finding your UPI apps…</p>
            ) : (
              apps.map((a) => (
                <Button key={a.id} block onClick={() => void launch(a)}>
                  Copy UPI ID and open {a.name}
                </Button>
              ))
            )
          ) : (
            // No amount in the link, so the UPI app asks for it. Some apps may still refuse.
            <a
              href={`upi://pay?${new URLSearchParams({ pa: upi, pn: name.slice(0, 40), cu: "INR" })}`}
              className={buttonClass("primary", "md", true)}
            >
              Try opening my UPI app
            </a>
          )}
        </div>
      </Sheet>
    </>
  );
}
