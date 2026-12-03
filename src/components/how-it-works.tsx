import { Hand, Users } from "lucide-react";
import { Ticket } from "./ticket";

/** Splitting, shown on a small receipt: three friends, one example of each kind of line. */
export function HowItWorks() {
  const lines = [
    {
      icon: Users,
      name: "Porotta basket",
      price: "₹90",
      how: "Everyone",
      share: "₹30 each, all three",
    },
    {
      icon: Hand,
      name: "Beef fry",
      price: "₹180",
      how: "Shared",
      share: "₹90 each, the two who tapped it",
    },
  ];
  return (
    <div className="space-y-3 text-sm">
      <Ticket
        tone="pop-blue"
        stub={
          <p className="px-4 pb-3 pt-5">
            Lines nobody taps stay with whoever made the bill. If someone else paid, every line must
            be picked first.
          </p>
        }
      >
        <div className="space-y-3 p-4 pb-5">
          {lines.map((l) => (
            <div key={l.name}>
              <p className="flex items-baseline justify-between gap-2 font-semibold">
                <span>{l.name}</span>
                <span className="num">{l.price}</span>
              </p>
              <p className="mt-1 flex items-center gap-2 text-xs">
                <span className="flex items-center gap-1 rounded-full bg-[#101014] px-2.5 py-1 font-semibold text-white">
                  <l.icon className="h-3 w-3" /> {l.how}
                </span>
                {l.share}
              </p>
            </div>
          ))}
        </div>
      </Ticket>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <p className="pop pop-lav p-3">
          <b className="block">GST</b>follows each item
        </p>
        <p className="pop pop-orange p-3">
          <b className="block">Service and tip</b>follow how much you had
        </p>
        <p className="pop pop-lime p-3">
          <b className="block">Delivery</b>is split equally
        </p>
      </div>
      <p className="text-center text-muted-foreground">
        Paying happens in your UPI app. SplitClub never holds money.
      </p>
    </div>
  );
}
