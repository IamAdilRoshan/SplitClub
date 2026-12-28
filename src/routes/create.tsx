import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  Check,
  Hand,
  Keyboard,
  Mic,
  Pizza,
  Plus,
  RotateCcw,
  ScanLine,
  Trash2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import cameraArt from "@/assets/3d/camera.webp";
import receiptArt from "@/assets/3d/receipt.webp";
import { ActionBar } from "@/components/action-bar";
import { MemberShell } from "@/components/app-shell";
import { Button, PageHeader, Sheet } from "@/components/kit";
import { ReceiptLine } from "@/components/receipt-line";
import { BillCamera } from "@/components/bill-camera";
import { ScanReplay } from "@/components/scan-replay";
import { tear, Ticket } from "@/components/ticket";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { createBill } from "@/lib/bills";
import { useDraft, useSavedDraft } from "@/hooks/use-draft";
import { takeShared } from "@/hooks/use-shared-image";
import { saveDraft } from "@/lib/draft";
import { haptic } from "@/lib/haptics";
import { mergeScan } from "@/lib/merge-scan";
import { payKey } from "@/lib/upi";
import { inr, isUpi, newId, r2, MAX_RUPEES } from "@/lib/split";
import type { Item } from "@/lib/types";
import type { ReadBill } from "@/lib/receipt";
import { canScan, scanBill } from "@/lib/scan";
import { itemsFromText } from "@/lib/typed-items";
import { cn } from "@/lib/utils";

const text = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : undefined;

export const Route = createFileRoute("/create")({
  // Filled in by Scan & pay: where you paid, and how much.
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    place?: string | undefined;
    paid?: string | undefined;
    mode?: string | undefined;
    scan?: string | undefined;
    trip?: string | undefined;
    shared?: string | undefined;
  } => ({
    // From Home’s "Scan the bill": open the camera straight away.
    scan: text(s["scan"]),
    place: text(s["place"]),
    paid: text(s["paid"]),
    // "type": the form. Kept in the URL so Back returns to the Scan / Type choice.
    mode: text(s["mode"]),
    // The trip room it was started from.
    trip: text(s["trip"]),
    // A picture shared from another app is waiting (see useSharedImage).
    shared: text(s["shared"]),
  }),
  head: () => ({ meta: [{ title: "New bill — SplitClub" }] }),
  component: () => (
    <MemberShell back="/">
      <CreateBill />
    </MemberShell>
  ),
});

/**
 * Shared: whoever taps it splits it. Everyone: all who join pay a part.
 * By pieces: a fixed number of pieces; each person takes as many as they ate (2 of 4 quarters).
 */
type Mode = "shared" | "table" | "pieces";

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "shared", label: "Shared", hint: "Only those who tap it pay" },
  { value: "table", label: "Everyone", hint: "Everyone who joins pays a part" },
  { value: "pieces", label: "By pieces", hint: "Each person takes as many pieces as they ate" },
];

const MAX_PIECES = 20;

/** Local calendar day as yyyy-mm-dd, the value a date box wants. */
const dayOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The chosen day as a time: now if it’s today, else midday that day (never in the future). */
const timeOf = (day: string) => {
  if (!day || day >= dayOf(Date.now())) return Date.now();
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12).getTime();
};

/**
 * Sum of "+"-separated parts, split into rupees and percent: "41.75+41.75" (CGST + SGST)
 * → 83.5 rupees; "2.5%+2.5%" → 5 percent. Invalid parts count as 0.
 */
function parseParts(raw: string): { amt: number; pct: number } {
  let amt = 0;
  let pct = 0;
  for (const part of raw.split("+")) {
    const s = part.trim();
    const n = parseFloat(s);
    if (!s || !Number.isFinite(n) || n < 0) continue;
    if (s.endsWith("%")) pct += n;
    else amt += n;
  }
  return { amt, pct };
}

/** "120" → 120, "5%" → 5% of `base`, "40+40" → 80. Empty/invalid → 0. */
function amountOrPercent(raw: string, base: number): number {
  const { amt, pct } = parseParts(raw);
  return Math.round((amt + (base * pct) / 100) * 100) / 100;
}

// GST slabs on Indian bills. Anything else from a typed amount is probably a typo.
const GST_SLABS = [0, 5, 12, 18, 28];
const fmtPct = (n: number) => `${Math.round(n * 100) / 100}%`;

type BillDraft = {
  from: string;
  restaurant: string;
  hostName: string;
  upi: string;
  items: Item[];
  gst: string;
  service: string;
  tip: string;
  fees: string;
  discount: string;
  perItemGst: boolean;
  date?: string;
  name: string;
  price: string;
  /** Which lines came from a photo: scanning again replaces those, never the typed ones. */
  scanned?: string[];
};

/** One Undo at a time on this screen. */
const UNDO = "undo-bill";

type Scanned = Awaited<ReturnType<typeof scanBill>>;

/** A typed receipt line, cleaned up; or what’s wrong with it. */
function parseLine(name: string, price: string): { name: string; price: number } | string {
  const value = r2(parseFloat(price));
  if (!name.trim()) return "Enter the item name.";
  if (!(value > 0)) return "Enter the price.";
  if (value > MAX_RUPEES) return "That price is too big. Check it.";
  return { name: name.trim().slice(0, 60), price: value };
}

function CreateBill() {
  const navigate = useNavigate();
  const { user, profile, updateProfile } = useAuth();
  const search = Route.useSearch();
  const trip = search.trip;
  // A trip’s half-typed bill stays with that trip.
  const draftKey = trip ? `create:${user?.uid}:${trip}` : `create:${user?.uid}`;
  const kept = useSavedDraft<BillDraft>(draftKey);
  // A fresh hand-over from Scan & pay wins over an older draft.
  const handed = search.place ? `${search.place}|${search.paid}` : "";
  const saved = !handed || kept?.from === handed ? kept : undefined;
  const from = handed || saved?.from || "";
  const [restaurant, setRestaurant] = useState(saved?.restaurant ?? search.place ?? "");
  const paid = parseFloat(search.paid ?? "") || 0;
  // In the app, New bill starts by asking: scan the shop’s QR and pay, or type the bill out.
  const typing = search.mode === "type" || !canScan() || Boolean(search.place || saved);
  const showForm = () => void navigate({ to: "/create", search: { mode: "type", trip } });
  // The scan under way: the camera is open, then its photo is read, then the result replays.
  const [scan, setScan] = useState<{
    photo?: string;
    result?: Scanned;
    /** The website is fetching its reader. */
    setup?: boolean;
  } | null>(null);
  const scanning = scan !== null;
  // The scanned bill’s photo, kept on the receipt to compare with.
  // shortcut: not saved in the draft, so it’s gone if the app restarts; store it if people miss it.
  const [photo, setPhoto] = useState<string | null>(null);
  const [viewPhoto, setViewPhoto] = useState(false);
  // The line being fixed.
  const [editingId, setEditingId] = useState<string | null>(null);
  // What the bill photo said, to compare with what’s typed in.
  const [read, setRead] = useState<ReadBill | null>(null);

  const scanPhoto = () => setScan({});
  const closeCamera = useCallback(() => setScan(null), []);
  const readPhoto = async (photo: string, shared = false) => {
    setScan({ photo });
    try {
      const result = await scanBill(photo, (setup) => setScan({ photo, setup }));
      // A payment screenshot: it’s paid, so on to what it was (split, lent, just me). Checked
      // first, as its lone amount also reads as one nameless line.
      if (result.payment) {
        setScan(null);
        const { amount, to } = result.payment;
        return void navigate({ to: "/pay", search: { paid: String(amount), to }, replace: true });
      }
      if (result.bill.items.length) return setScan({ photo, result });
      if (shared) {
        // Sent here on purpose: keep the picture by the form, to type the items from.
        setPhoto(photo);
        showForm();
        toast("Couldn’t read items in that picture. Type or say them below.");
      } else {
        toast.error("Couldn’t find any items on that photo. Try again, or close to type it.");
        return setScan({}); // straight back to the camera for another go
      }
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
    setScan(null);
  };
  /** Fill the form from the photo, once the replay is over. */
  const applyScan = (r: ReadBill) => {
    const again = scanned.length > 0;
    // Quantities are ignored: every line is shared by whoever taps it.
    const lines = r.items.map((i) => ({ id: newId(), name: i.name, price: i.price, portions: 1 }));
    // A new photo replaces what the last one filled in. What was typed by hand stays.
    const typed = items.filter((i) => !scanned.includes(i.id));
    setItems(mergeScan(typed, lines));
    setScanned(lines.map((i) => i.id));
    // It may be an older bill they had begun, so say it and offer to leave it out.
    // Not dismissed first: the same id swaps the message, a dismissal would take this one too.
    if (again) offerUndo("Scanned again");
    else if (typed.length)
      toast(`Added to the ${typed.length === 1 ? "item" : `${typed.length} items`} you typed`, {
        id: UNDO,
        duration: 10_000,
        closeButton: true,
        action: { label: "Photo only", onClick: () => setItems(lines) },
      });
    else toast.dismiss(UNDO);
    setRestaurant((v) => (again ? r.place || v : v || r.place));
    const fill = (set: (f: (v: string) => string) => void, n: number) =>
      set((v) => (n > 0 ? String(n) : again ? "" : v));
    fill(setGst, r.tax);
    fill(setService, r.service);
    fill(setFees, r.fees);
    fill(setDiscount, r.discount);
    if (r.date) setDate(dayOf(r.date));
    setRead(r);
    setPhoto(scan?.photo ?? null);
    setScan(null);
    haptic("success");
    // Already on the form: leave the address alone, it may hold what was paid.
    if (!typing) showForm();
  };
  const autoScanned = useRef(false);
  useEffect(() => {
    if (!search.scan || !canScan() || autoScanned.current) return;
    autoScanned.current = true;
    // Drop ?scan first, so Back doesn’t reopen the camera.
    void navigate({ to: "/create", search: { trip }, replace: true }).then(scanPhoto);
  });
  // Each share has its own value, so one arriving while this screen is open is read too.
  const tookShare = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!search.shared || tookShare.current === search.shared) return;
    tookShare.current = search.shared;
    const picture = takeShared();
    void navigate({ to: "/create", search: { trip }, replace: true }).then(() => {
      if (picture) void readPhoto(picture, true);
    });
  });
  const [hostName, setHostName] = useState(saved?.hostName ?? "");
  const [upi, setUpi] = useState(saved?.upi ?? "");
  const [items, setItems] = useState<Item[]>(saved?.items ?? []);
  const [gst, setGst] = useState(saved?.gst ?? "");
  const [service, setService] = useState(saved?.service ?? "");
  const [tip, setTip] = useState(saved?.tip ?? "");
  const [fees, setFees] = useState(saved?.fees ?? "");
  const [discount, setDiscount] = useState(saved?.discount ?? "");
  const [scanned, setScanned] = useState<string[]>(saved?.scanned ?? []);
  const [saving, setSaving] = useState(false);
  // The day you ate. It files the bill, and its money, under that day.
  const [date, setDate] = useState(saved?.date ?? dayOf(Date.now()));
  // Shows a GST % box on each item, for bills that print different rates per item.
  const [perItemGst, setPerItemGst] = useState(saved?.perItemGst ?? false);

  // New item draft
  const [name, setName] = useState(saved?.name ?? "");
  const [price, setPrice] = useState(saved?.price ?? "");
  const [mode, setMode] = useState<Mode>("shared");
  const [pieces, setPieces] = useState("");
  const started = Boolean(
    items.length ||
    name ||
    price ||
    gst ||
    service ||
    tip ||
    fees ||
    discount ||
    (restaurant && !search.place),
  );
  useDraft<BillDraft>(
    draftKey,
    started
      ? {
          from,
          restaurant,
          hostName,
          upi,
          items,
          gst,
          service,
          tip,
          fees,
          discount,
          perItemGst,
          date,
          name,
          price,
          scanned,
        }
      : null,
  );
  /** Say what happened to the whole bill, with a way back to how it is now. */
  const offerUndo = (message: string) => {
    const was = { restaurant, items, name, price, gst, service, tip, fees, discount };
    const also = { perItemGst, date, read, photo, scanned };
    toast(message, {
      id: UNDO,
      duration: Infinity,
      closeButton: true,
      action: {
        label: "Undo",
        onClick: () => {
          setRestaurant(was.restaurant);
          setItems(was.items);
          setName(was.name);
          setPrice(was.price);
          setGst(was.gst);
          setService(was.service);
          setTip(was.tip);
          setFees(was.fees);
          setDiscount(was.discount);
          setPerItemGst(also.perItemGst);
          setDate(also.date);
          setRead(also.read);
          setPhoto(also.photo);
          setScanned(also.scanned);
        },
      },
    });
  };
  const startOver = () => {
    offerUndo("Bill cleared");
    setRestaurant(search.place ?? "");
    setItems([]);
    for (const clear of [setName, setPrice, setGst, setService, setTip, setFees, setDiscount])
      clear("");
    setPerItemGst(false);
    setDate(dayOf(Date.now()));
    setRead(null);
    setPhoto(null);
    setScanned([]);
  };
  /** Flip an added line between Shared and Everyone. A line by pieces goes back to Shared. */
  const flip = (id: string) =>
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const { wholeTable, ...rest } = i;
        if (rest.portions > 1) return { ...rest, portions: 1 };
        return wholeTable ? rest : { ...rest, wholeTable: true };
      }),
    );

  useEffect(() => {
    if (!profile) return;
    setHostName((v) => v || profile.displayName);
    setUpi((v) => v || profile.upi);
  }, [profile]);

  const food = items.reduce((s, i) => s + i.price, 0);
  // GST: items with their own rate are taxed at it; the GST box covers everything else,
  // either as a rate ("5%") or as the bill’s total GST in rupees. Mirrors breakdown().
  const gstParts = parseParts(gst);
  // Only percentages typed ("5%" or "2.5%+2.5%") → a rate; otherwise it’s the bill’s GST in ₹.
  const gstPct = gstParts.pct > 0 && gstParts.amt === 0 ? gstParts.pct : null;
  const ownRate = (i: Item) => typeof i.taxRate === "number";
  const explicitTax = items.reduce(
    (s, i) => s + (ownRate(i) ? (i.price * i.taxRate!) / 100 : 0),
    0,
  );
  const restFood = items.reduce((s, i) => s + (ownRate(i) ? 0 : i.price), 0);
  // Rupees and percentages in one box add up: "40+2.5%".
  const restTax =
    restFood === 0 ? 0 : Math.max(0, gstParts.amt - explicitTax) + (restFood * gstParts.pct) / 100;
  const gstAmt = Math.round((explicitTax + restTax) * 100) / 100;
  // From a GST amount, work back to the rate it implies on the items without their own rate:
  // ₹83.50 on ₹1,670 of food = 5%. Each of those items is then taxed at that rate.
  const impliedRate =
    gstPct === null && restFood > 0 && restTax > 0 ? (restTax / restFood) * 100 : null;
  const offSlab = impliedRate !== null && !GST_SLABS.some((s) => Math.abs(s - impliedRate) <= 0.15);
  const gstNote =
    gstAmt <= 0
      ? null
      : impliedRate !== null
        ? `= ${fmtPct(impliedRate)} on ${inr(restFood)}${explicitTax > 0 ? " (other items)" : ""}`
        : `= ${inr(gstAmt, { decimals: gstAmt % 1 !== 0 })}`;
  const serviceAmt = amountOrPercent(service, food);
  const tipAmt = amountOrPercent(tip, food);
  // Delivery, packaging, platform fees: rupees only, split equally in the bill.
  const feesAmt = Math.round((parseFloat(fees) || 0) * 100) / 100;
  const gross = food + gstAmt + serviceAmt + tipAmt + feesAmt;
  // Rupees, or a percentage of the food.
  const offAmt = Math.min(amountOrPercent(discount, food), gross);
  const exact = gross - offAmt;
  const total = r2(exact);
  const setItemRate = (id: string, raw: string) => {
    const v = parseFloat(raw);
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const { taxRate: _old, ...rest } = i;
        return Number.isFinite(v) && v >= 0 && v <= 40 ? { ...rest, taxRate: v } : rest;
      }),
    );
  };

  const removeItem = (item: Item, at: number) => {
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    toast(`Removed ${item.name || "the line"}`, {
      id: UNDO,
      duration: Infinity,
      closeButton: true,
      action: {
        label: "Undo",
        onClick: () => setItems((prev) => [...prev.slice(0, at), item, ...prev.slice(at)]),
      },
    });
  };
  // An Undo left on screen after leaving would do nothing.
  useEffect(() => () => void toast.dismiss(UNDO), []);

  // Derived, so a deleted or replaced line can’t stay "being fixed".
  const editing = items.some((i) => i.id === editingId);
  const saveLine = (id: string, name: string, price: string) => {
    const line = parseLine(name, price);
    if (typeof line === "string") return void toast.error(line);
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...line } : i)));
    // Lines the photo had no readable name for are named one after another.
    setEditingId(items.find((i) => i.id !== id && !i.name)?.id ?? null);
  };

  const nameBox = useRef<HTMLInputElement>(null);
  const priceBox = useRef<HTMLInputElement>(null);
  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    // No price typed: the name box may hold several lines, typed or said: "salad 140, tea 60".
    const said = price.trim() ? null : itemsFromText(name);
    const several = said && (said.items.length > 1 || (said.items.length === 1 && said.rest));
    if (said?.items.length === 1 && !several) {
      // One line could be a dish like "Chicken 65": show the guess in the boxes to confirm.
      const [guess] = said.items;
      setName(guess!.name);
      setPrice(String(guess!.price));
      return void (guess!.name ? priceBox : nameBox).current?.focus();
    }
    let lines: { name: string; price: number }[];
    if (said && several) {
      const wrong = said.items.find((l) => !(l.price > 0) || l.price > MAX_RUPEES);
      if (wrong) return void toast.error(`Check the price ${wrong.price}.`);
      lines = said.items.map((l) => ({ name: l.name.slice(0, 60), price: r2(l.price) }));
    } else {
      const line = parseLine(name, price);
      if (typeof line === "string") return void toast.error(line);
      lines = [line];
    }
    const count = mode === "pieces" ? parseInt(pieces, 10) : 1;
    if (mode === "pieces" && lines.length > 1) {
      toast.error("Add a dish by pieces on its own.");
      return;
    }
    if (mode === "pieces" && !(count >= 2 && count <= MAX_PIECES)) {
      toast.error(`How many pieces? Enter 2 to ${MAX_PIECES}.`);
      return;
    }
    const added = lines.map((line) => {
      const item: Item = { id: newId(), ...line, portions: count };
      if (mode === "table") item.wholeTable = true;
      return item;
    });
    setItems((prev) => [...prev, ...added]);
    haptic("tick");
    if (added.length > 1) {
      const ids = new Set(added.map((i) => i.id));
      toast(`Added ${added.length} items`, {
        id: UNDO,
        duration: 10_000,
        closeButton: true,
        action: {
          label: "Undo",
          onClick: () => setItems((prev) => prev.filter((i) => !ids.has(i.id))),
        },
      });
    }
    // Words without a price stay, so the price can be added.
    setName(said?.rest ?? "");
    setPrice("");
    setPieces("");
    setMode("shared");
    nameBox.current?.focus();
  };

  const stub = useRef<HTMLDivElement>(null);
  const [torn, setTorn] = useState(false);
  const [help, setHelp] = useState(false);

  // The field a toast is complaining about: marked and focused, so it can be found.
  const [bad, setBad] = useState("");
  const fail = (field: string, message: string) => {
    toast.error(message);
    setBad(field);
    document.getElementById(field)?.focus();
  };

  const launch = async () => {
    if (!user) return;
    if (editing) {
      toast.error("Tap Done on the line you’re fixing first.");
      return;
    }
    if (!restaurant.trim()) {
      fail("restaurant", "Where did you eat?");
      return;
    }
    if (!hostName.trim()) {
      fail("host", "Enter your name.");
      return;
    }
    if (!isUpi(upi)) {
      fail("upi", "Enter a valid UPI ID, like name@okhdfcbank.");
      return;
    }
    if (items.length === 0) {
      toast.error("Add at least one item.");
      return;
    }
    // Friends pick lines by name, so a price the photo had no readable name for needs one.
    const unnamed = items.find((i) => !i.name.trim());
    if (unnamed) {
      toast.error("Type a name for each line first.");
      setEditingId(unnamed.id);
      return;
    }
    if (total > MAX_RUPEES) {
      toast.error("That total is too big. Check the items and charges.");
      return;
    }

    setSaving(true);
    try {
      const code = await createBill(user.uid, {
        restaurant: restaurant.trim().slice(0, 80),
        hostName: hostName.trim().slice(0, 40),
        upi: upi.trim(),
        taxAmount: gstAmt,
        serviceCharge: serviceAmt,
        tip: tipAmt,
        equalFees: feesAmt,
        discount: offAmt,
        trip,
        date: timeOf(date),
        items: items.map(({ id: _id, ...rest }) => rest),
      });
      // Remember name/UPI for next time.
      if (profile && (profile.upi !== upi.trim() || !profile.displayName)) {
        void updateProfile({
          upi: upi.trim(),
          displayName: profile.displayName || hostName.trim(),
        });
      }
      saveDraft(draftKey, null);
      if (from) saveDraft(payKey(user.uid), null); // the payment is accounted for
      // The bill is saved: rip off the stub, then show it.
      haptic("success");
      await tear(stub.current);
      setTorn(true);
      void navigate({ to: "/bill/$code", params: { code } });
    } catch (e) {
      toast.error(authErrorMessage(e));
      setSaving(false);
    }
  };

  // Both screens show it: with a half-typed bill saved, the camera opens over the form.
  const replay =
    scan &&
    (scan.photo ? (
      <ScanReplay
        photo={scan.photo}
        boxes={scan.result?.boxes ?? null}
        setup={scan.setup}
        onDone={() => scan.result && applyScan(scan.result.bill)}
      />
    ) : (
      <BillCamera onPhoto={(p) => void readPhoto(p)} onClose={closeCamera} />
    ));

  if (!typing)
    return (
      <div>
        <PageHeader title="New bill" back="/" />
        {replay}
        <Ticket
          art={
            <img
              src={cameraArt}
              alt=""
              aria-hidden
              className="float pointer-events-none absolute z-10 -right-2 -top-9 h-36 w-36"
            />
          }
          className="mt-8"
          tone="pop-blue"
          stub={
            <button
              type="button"
              onClick={showForm}
              className="press flex w-full items-center gap-4 p-5 text-left"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-white">
                <Keyboard className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xl font-bold">Type it</span>
                <span className="block text-sm">Add the items yourself</span>
              </span>
            </button>
          }
        >
          <button
            type="button"
            disabled={scanning}
            onClick={scanPhoto}
            className="press relative block min-h-64 w-full p-5 text-left disabled:opacity-60"
          >
            <img
              src={receiptArt}
              alt=""
              aria-hidden
              className="mx-auto mt-10 h-28 w-28 -rotate-6"
            />
            <span className="mt-3 block text-center text-3xl font-bold">
              {scanning ? "Reading the bill…" : "Scan the bill"}
            </span>
            <span className="mt-1 flex items-center justify-center gap-2 text-sm">
              <Camera className="h-4 w-4" /> Take a photo. Items fill in.
            </span>
          </button>
        </Ticket>
      </div>
    );

  return (
    <div className="pb-20">
      {replay}
      <PageHeader
        title="New bill"
        back="/"
        action={
          <div className="flex items-center gap-1">
            {started && (
              <Button
                size="sm"
                variant="ghost"
                className="h-12 w-12 !px-0"
                aria-label="Start over"
                onClick={startOver}
              >
                <RotateCcw className="h-5 w-5" />
              </Button>
            )}
            {canScan() && (
              <Button
                size="sm"
                variant="secondary"
                className="h-12"
                data-haptic="tap"
                disabled={scanning}
                onClick={scanPhoto}
              >
                <ScanLine className="h-5 w-5" /> {scanned.length ? "Rescan" : "Scan"}
              </Button>
            )}
          </div>
        }
      />
      {/* Always there, so screen readers hear the result when it lands. */}
      <div role="status">
        {read && (
          <ReadStamp read={read} total={total} onRescan={canScan() ? scanPhoto : undefined} />
        )}
      </div>
      {paid > 0 && (
        <Stamp good={Math.abs(total - paid) < 1}>
          You paid {inr(paid, { decimals: paid % 1 !== 0 })}.{" "}
          {Math.abs(total - paid) < 1
            ? "The bill adds up."
            : `Add the items and taxes until the total matches (now ${inr(total)}).`}
        </Stamp>
      )}

      <Ticket
        tone="pop-blue"
        className="mt-3"
        stubRef={stub}
        torn={torn}
        stub={
          <div className="space-y-2 px-4 pb-4 pt-6">
            {[
              { id: "gst", label: "GST", value: gst, set: setGst, amt: gstAmt },
              { id: "svc", label: "Service", value: service, set: setService, amt: serviceAmt },
              { id: "tip", label: "Tip", value: tip, set: setTip, amt: tipAmt },
              {
                id: "fees",
                label: "Delivery & fees",
                value: fees,
                set: setFees,
                amt: feesAmt,
                placeholder: "₹",
              },
              {
                id: "off",
                label: "Discount",
                value: discount,
                set: setDiscount,
                amt: offAmt,
              },
            ].map((f) => (
              <div key={f.id} className="flex items-center gap-3">
                <label className="min-w-0 flex-1 text-sm font-medium" htmlFor={f.id}>
                  {f.label}
                  {/* What a "5%" comes to, or which rate a GST amount implies, to check against the bill. */}
                  <span className="num block text-xs font-normal" aria-live="polite">
                    {f.id === "gst"
                      ? gstNote
                      : f.amt > 0 &&
                        `${f.id === "off" ? "−" : "="} ${inr(f.amt, { decimals: f.amt % 1 !== 0 })}`}
                  </span>
                </label>
                <input
                  id={f.id}
                  className="field num w-32 text-right"
                  // Phone number pads have no % or + key, so boxes that take them use the
                  // normal keyboard; the rupee-only box keeps the number pad.
                  inputMode={f.placeholder ? "decimal" : "text"}
                  autoComplete="off"
                  placeholder={f.placeholder ?? "₹ or %"}
                  value={f.value}
                  onChange={(e) =>
                    f.set(e.target.value.replace(f.placeholder ? /[^0-9.]/g : /[^0-9.%+]/g, ""))
                  }
                />
              </div>
            ))}
            {offSlab && (
              <p className="rounded-[14px] bg-[var(--c-pink)] px-3 py-2 text-sm text-ink">
                That works out to {fmtPct(impliedRate!)} GST. Bills usually use 5%, 12% or 18%, so
                check the GST amount, or whether some items have a different rate.
              </p>
            )}
            <div className="flex flex-wrap gap-x-4">
              <button
                type="button"
                onClick={() => {
                  // Turning it off drops the per-item rates, so one GST applies again.
                  if (perItemGst) setItems((prev) => prev.map(({ taxRate: _r, ...rest }) => rest));
                  setPerItemGst((v) => !v);
                }}
                className="min-h-12 text-left text-sm font-semibold underline underline-offset-4"
              >
                {perItemGst ? "Use one GST rate" : "Different GST per item?"}
              </button>
              <button
                type="button"
                aria-expanded={help}
                onClick={() => setHelp((v) => !v)}
                className="min-h-12 text-sm font-semibold underline underline-offset-4"
              >
                How GST works
              </button>
            </div>
            {help && (
              <p className="text-sm">
                Type the bill’s GST in ₹ (CGST + SGST together, like 41.75+41.75) or as a rate like
                5%. Each person pays GST on what they ate; service and tip follow how much they ate.
                Delivery, packaging and platform fees are split equally.
              </p>
            )}
            {perItemGst && (
              <p className="text-sm">
                Type each item’s rate from the bill in the list above. Items left empty use the GST
                box.
              </p>
            )}
            <div className="flex flex-wrap gap-3 border-t-2 border-dashed border-ink/35 pt-3 [&>*]:min-w-[min(100%,8rem)] [&>*]:flex-1">
              <div>
                <label className="label" htmlFor="host">
                  Your name
                </label>
                <input
                  id="host"
                  aria-invalid={bad === "host" && !hostName.trim()}
                  className="field"
                  maxLength={40}
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="upi">
                  Your UPI ID
                </label>
                <input
                  id="upi"
                  aria-invalid={bad === "upi" && !isUpi(upi)}
                  className="field"
                  placeholder="name@okhdfcbank"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={upi}
                  onChange={(e) => setUpi(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-end justify-between gap-3 pt-2">
              <span className="text-sm font-semibold">Total</span>
              <span className="num text-amount font-bold leading-none">{inr(total)}</span>
            </div>
          </div>
        }
      >
        <div className="px-4 pb-6 pt-4">
          {photo && (
            <button
              type="button"
              onClick={() => setViewPhoto(true)}
              className="press mx-auto mb-3 block pop"
            >
              <img src={photo} alt="" className="h-24 rounded-[12px] border-2 border-ink" />
              <span className="mt-1 block text-xs font-semibold">Tap to compare</span>
            </button>
          )}
          <p className="mx-auto w-fit rounded-full bg-ink px-5 py-1 text-xs font-semibold text-white">
            Receipt
          </p>
          <input
            id="restaurant"
            aria-invalid={bad === "restaurant" && !restaurant.trim()}
            aria-label="Place"
            className={cn("big-amount mt-2 min-h-12 !text-2xl !leading-10", read && "printed")}
            placeholder="Place name"
            maxLength={80}
            value={restaurant}
            onChange={(e) => setRestaurant(e.target.value)}
          />
          <label
            className={cn("mt-1 flex items-center justify-center gap-2 text-sm", read && "printed")}
          >
            <span>Ate on</span>
            <input
              type="date"
              className="field num w-auto min-h-12"
              value={date}
              max={dayOf(Date.now())}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>

          {items.length === 0 ? (
            <p className="py-6 text-center text-sm">Items you add print here.</p>
          ) : (
            <ul className="mt-3">
              {items.map((item, index) => (
                <li
                  key={item.id}
                  className="printed border-b border-ink/15"
                  // Lines read from a photo print one after another.
                  style={
                    read && index < read.items.length
                      ? { animationDelay: `${Math.min(index + 1, 15) * 90}ms` }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 py-2">
                      <ReceiptLine
                        item={item}
                        editing={editingId === item.id}
                        onEdit={() => setEditingId(item.id)}
                        onSave={(name, price) => saveLine(item.id, name, price)}
                      />
                      <button
                        type="button"
                        onClick={() => flip(item.id)}
                        aria-label={`${item.name || inr(item.price)}: ${item.portions > 1 ? `${item.portions} pieces` : item.wholeTable ? "everyone pays" : "shared"}. Tap to change`}
                        className="press flex min-h-12 items-center"
                      >
                        <span
                          className={cn(
                            "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                            item.wholeTable ? "bg-ink text-white" : "bg-white/60",
                          )}
                        >
                          {item.portions > 1 ? (
                            <Pizza className="h-3.5 w-3.5" />
                          ) : item.wholeTable ? (
                            <Users className="h-3.5 w-3.5" />
                          ) : (
                            <Hand className="h-3.5 w-3.5" />
                          )}
                          {item.portions > 1
                            ? `${item.portions} pieces`
                            : item.wholeTable
                              ? "Everyone"
                              : "Shared"}
                          {!perItemGst &&
                            typeof item.taxRate === "number" &&
                            ` · ${item.taxRate}% GST`}
                        </span>
                      </button>
                    </div>
                    {perItemGst && (
                      <label className="relative shrink-0">
                        <span className="sr-only">GST % for {item.name || inr(item.price)}</span>
                        <input
                          aria-label={`GST % for ${item.name || inr(item.price)}`}
                          className="field num w-[4.5rem] pl-2.5 pr-6"
                          inputMode="decimal"
                          // Empty means "use the general GST above".
                          placeholder={
                            gstPct !== null
                              ? String(gstPct)
                              : impliedRate !== null
                                ? String(Math.round(impliedRate * 100) / 100)
                                : "–"
                          }
                          defaultValue={item.taxRate ?? ""}
                          onChange={(e) =>
                            setItemRate(item.id, e.target.value.replace(/[^0-9.]/g, ""))
                          }
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs">
                          %
                        </span>
                      </label>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${item.name || inr(item.price)}`}
                      onClick={() => removeItem(item, index)}
                      className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={addItem} className="mt-4 space-y-3 rounded-[20px] bg-white/35 p-3">
            <div className="grid grid-cols-[2fr_1fr_auto] gap-2">
              <input
                ref={nameBox}
                aria-label="Item name"
                className="field"
                placeholder="Item name"
                // Room for several lines said at once.
                maxLength={400}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                ref={priceBox}
                aria-label="Price in rupees"
                className="field num"
                inputMode="decimal"
                placeholder="₹ 0"
                value={price}
                onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))}
              />
              <Button type="submit" aria-label="Add item" className="w-12 px-0">
                <Plus className="h-5 w-5" />
              </Button>
            </div>
            <SplitPicker mode={mode} onMode={setMode} pieces={pieces} onPieces={setPieces} />
            <p className="flex items-start justify-center gap-1.5 text-center text-xs">
              <Mic aria-hidden className="h-3.5 w-3.5 shrink-0" />
              <span>
                Several at once? Type or say “salad 140, tea 60” in the name box, using your
                keyboard’s mic.
              </span>
            </p>
          </form>
        </div>
      </Ticket>

      <Sheet open={viewPhoto && !!photo} onClose={() => setViewPhoto(false)} title="Bill photo">
        {photo && <img src={photo} alt="Your bill" className="w-full rounded-[16px]" />}
      </Sheet>

      {/* No tab bar on this screen, so the total bar sits at the bottom. */}
      <ActionBar label="Bill total" value={inr(total)}>
        <Button onClick={launch} loading={saving} disabled={items.length === 0}>
          Create bill
        </Button>
      </ActionBar>
    </div>
  );
}

/** A note rubber-stamped above the receipt: blue when the numbers agree, pink when not. */
function ReadStamp({
  read,
  total,
  onRescan,
}: {
  read: ReadBill;
  total: number;
  onRescan?: (() => void) | undefined;
}) {
  const off = Boolean(read.total) && Math.abs(total - read.total!) >= 1;
  let verdict: string;
  if (off) {
    verdict = `The bill’s total is ${inr(read.total!)}, this comes to ${inr(total)}. Check the lines and taxes.`;
  } else if (read.total) {
    verdict = `This adds up to the bill’s total, ${inr(read.total)}.`;
  } else if (read.verified) {
    verdict = "They added up to the bill’s own subtotal.";
  } else {
    verdict = "Check each line against the bill, and tap one to fix it.";
  }
  // Handwritten bills: the price was clear, the name wasn’t.
  const unnamed = read.items.filter((i) => !i.name).length;
  const good = read.total ? !off : read.verified;
  return (
    <Stamp good={good}>
      Read {read.items.length} {read.items.length === 1 ? "item" : "items"} from your photo.{" "}
      {verdict}
      {read.taxIncluded && " The prices already include GST."}
      {unnamed > 0 &&
        ` ${unnamed === 1 ? "One name" : `${unnamed} names`} couldn’t be read: tap ${unnamed === 1 ? "that line" : "those lines"} to type ${unnamed === 1 ? "it" : "them"}.`}
      {/* Enough wrong with it: a second photo is often quicker than fixing lines. */}
      {(!good || unnamed > 0) && onRescan && (
        <button
          type="button"
          data-haptic="tap"
          onClick={onRescan}
          className="press mt-2 flex min-h-12 items-center gap-2 rounded-full bg-ink px-5 font-semibold text-white"
        >
          <Camera className="h-4 w-4" /> Take another photo
        </button>
      )}
    </Stamp>
  );
}

function Stamp({ good, children }: { good: boolean; children: ReactNode }) {
  const Icon = good ? Check : TriangleAlert;
  return (
    <div className={cn("pop mt-3 flex gap-3 p-3 text-sm", good ? "pop-blue" : "pop-pink")}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** How the next item is split. */
function SplitPicker({
  mode,
  onMode,
  pieces,
  onPieces,
}: {
  mode: Mode;
  onMode: (m: Mode) => void;
  pieces: string;
  onPieces: (v: string) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap gap-1.5 [&>*]:flex-1 [&>*]:px-3">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            aria-pressed={mode === m.value}
            onClick={() => onMode(m.value)}
            className={cn(
              "press min-h-12 rounded-full border text-sm font-semibold",
              mode === m.value ? "border-ink bg-ink text-white" : "border-input",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      {mode === "pieces" && (
        <input
          aria-label="How many pieces"
          className="field num"
          inputMode="numeric"
          placeholder="How many pieces?"
          value={pieces}
          onChange={(e) => onPieces(e.target.value.replace(/\D/g, "").slice(0, 2))}
        />
      )}
      <p className="text-center text-xs">{MODES.find((m) => m.value === mode)?.hint}</p>
    </>
  );
}
