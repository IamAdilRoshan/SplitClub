import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link, useRouter } from "@tanstack/react-router";
import { Share, ChevronLeft, Loader2, X } from "lucide-react";
import { useModalFocus } from "@/hooks/use-modal-focus";
import { useSheetDrag } from "@/hooks/use-sheet-drag";
import { avatarSrc } from "@/lib/avatar";
import { useSharedFace } from "@/lib/faces";
import { initialsLook } from "@/lib/initials";
import { useInstall } from "@/lib/install";
import { coin, SEAL_DEFS } from "@/lib/seal-parts";
import { inr, r2 } from "@/lib/split";
import { showLayers } from "@/lib/svg-layers";
import { cn, textZoom } from "@/lib/utils";
import { openSheets } from "@/hooks/use-android-back";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "md" | "sm";
  loading?: boolean;
  block?: boolean;
};

type Variant = "primary" | "secondary" | "ghost" | "danger";

/** Button look, shared by <Button> and links that act as buttons. */
export function buttonClass(variant: Variant = "primary", size: "md" | "sm" = "md", block = false) {
  return cn(
    "press tap relative inline-flex items-center justify-center gap-2 rounded-full font-medium disabled:opacity-50 disabled:pointer-events-none",
    size === "md"
      ? "min-h-12 px-5 py-1.5 text-center text-body"
      : "min-h-9 px-4 py-1 text-center text-sm",
    variant === "primary" && "bg-button text-primary-foreground font-semibold hover:bg-button/90",
    variant === "secondary" && "border border-border bg-card text-foreground hover:bg-secondary",
    variant === "ghost" && "text-muted-foreground hover:bg-secondary hover:text-foreground",
    variant === "danger" &&
      "border border-border bg-card text-destructive hover:bg-destructive-soft",
    block && "w-full",
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  block = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(buttonClass(variant, size, block), className)}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

const HINT_KEY = "splitclub-install-hidden";

/**
 * Tells website visitors they can keep SplitClub as an app. `hideable`: can be put away for good.
 * Not for guests on a bill: the installed iPhone app starts signed out, so they'd join it twice.
 */
export function InstallHint({ hideable = false }: { hideable?: boolean }) {
  const install = useInstall();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [hidden, setHidden] = useState(() => {
    try {
      return hideable && localStorage.getItem(HINT_KEY) === "1";
    } catch {
      return false;
    }
  });
  if (!install || hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      // Storage blocked: it shows again next time.
    }
  };
  return (
    <section aria-label="Install SplitClub" className="card flex items-center gap-3 p-3 text-left">
      <img src="/favicon.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Get the app</p>
        <p className="text-xs text-muted-foreground">No app store needed.</p>
      </div>
      <Button
        size="sm"
        className="shrink-0"
        onClick={typeof install === "function" ? install : () => setOpen(true)}
      >
        {typeof install === "function" ? "Install" : "Show how"}
      </Button>
      {hideable && (
        <button
          type="button"
          aria-label="Hide this"
          onClick={hide}
          className="-mx-2 flex h-12 w-9 shrink-0 items-center justify-center text-muted-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      <Sheet open={open} onClose={close} title="Add SplitClub to your phone">
        <InstallSteps iphone={install === "iphone"} />
      </Sheet>
    </section>
  );
}

function InstallSteps({ iphone }: { iphone: boolean }) {
  const steps = iphone
    ? [
        <>
          Tap <Share aria-hidden className="inline h-4 w-4 align-[-2px]" /> <strong>Share</strong>.
          If you don’t see it, tap <strong>•••</strong> first.
        </>,
        <>
          Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </>,
        <>Open SplitClub from your Home Screen and sign in there.</>,
      ]
    : [
        <>
          Open your browser’s menu, usually <strong>⋮</strong> or <strong>☰</strong>.
        </>,
        <>
          Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
        </>,
        <>Open SplitClub from your Home screen.</>,
      ];
  return (
    <>
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span
              aria-hidden
              className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--c-lime)] font-bold text-ink"
            >
              {i + 1}
            </span>
            <span className="min-w-0 pt-1">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-sm text-muted-foreground">
        Can’t find it? You may be inside another app, such as Instagram. Open{" "}
        <strong>splitclub.web.app</strong> in {iphone ? "Safari" : "Chrome"} instead.
      </p>
    </>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("card", className)}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <h2 className="text-compact font-medium text-muted-foreground">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  back,
  action,
}: {
  title: string;
  back?: string;
  action?: ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="flex flex-wrap items-center gap-2 pb-4 pt-2">
      {back && (
        <Link
          to={back}
          // Back to wherever you came from; `back` is only the fallback for a fresh visit.
          onClick={(e) => {
            if (!router.history.canGoBack()) return;
            e.preventDefault();
            router.history.back();
          }}
          aria-label="Back"
          className="-ml-3 flex h-12 w-12 items-center justify-center rounded-full text-foreground hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
      )}
      <h1
        className="flex-[1_1_0%] break-words text-2xl font-bold leading-tight"
        // Room for a short word at the phone’s text size; past that the action drops below.
        style={{ minWidth: `min(100%, ${4.8 * textZoom()}em)` }}
      >
        {title}
      </h1>
      {action}
    </header>
  );
}

export function Avatar({
  name,
  src: photo,
  uid,
  size = 36,
}: {
  name: string;
  src?: string | undefined;
  /** Their account, to show the avatar they made. A photo wins over it. */
  uid?: string | undefined;
  size?: number;
}) {
  const face = useSharedFace(uid);
  const src = photo || face?.photo || (face?.look ? avatarSrc(face.look) : undefined);
  const { initials, tint } = initialsLook(name);
  if (src) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-ink"
      style={{ width: size, height: size, background: tint, fontSize: (size * 0.38) / textZoom() }}
    >
      {initials}
    </span>
  );
}

/** Bottom sheet on phones, centred dialog on wider screens. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    // Android back closes the sheet instead of leaving the screen.
    openSheets.push(onClose);
    return () => {
      const i = openSheets.lastIndexOf(onClose);
      if (i >= 0) openSheets.splice(i, 1);
    };
  }, [open, onClose]);

  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel, onClose);
  useSheetDrag(open, panel, onClose);

  // Stays up for the slide out, showing what it last held: callers often clear that on close.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const last = useRef({ title, children });
  if (open) last.current = { title, children };
  useEffect(() => {
    if (open || !mounted) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setMounted(false), reduced ? 0 : 200);
    return () => clearTimeout(timer);
  }, [open, mounted]);

  if (!mounted) return null;
  // Portal to <body>: a sheet inside an animated section would otherwise be trapped under
  // the tab bar (animations create their own stacking layer).
  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-end justify-center sm:items-center",
        !open && "pointer-events-none",
      )}
      role="dialog"
      aria-modal
      aria-label={last.current.title}
    >
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        className={cn(
          "absolute inset-0 bg-black/60 backdrop-blur-[2px] duration-200",
          open ? "animate-in fade-in" : "animate-out fade-out fill-mode-forwards",
        )}
        onClick={onClose}
      />
      <div
        ref={panel}
        tabIndex={-1}
        className={cn(
          "hero relative outline-none max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-[24px]",
          open
            ? "animate-in slide-in-from-bottom duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
            : "animate-out slide-out-to-bottom duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)] fill-mode-forwards",
        )}
      >
        {/* Shows it can be pulled down; phones only. */}
        <span
          aria-hidden
          className="absolute left-1/2 top-2 h-1 w-9 -translate-x-1/2 rounded-full bg-foreground/25 sm:hidden"
        />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{last.current.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-3 flex h-12 w-12 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {last.current.children}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      {typeof icon === "string" ? (
        // A mascot pose.
        <img src={`/seal/${icon}.webp`} alt="" className="mb-3 h-28 w-auto" />
      ) : (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          {icon}
        </div>
      )}
      <p className="font-medium">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  // The pill slides from the old choice to the new one.
  const box = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const on = box.current?.querySelector<HTMLElement>("[aria-pressed=true]");
      const p = pill.current!;
      p.hidden = !on;
      if (!on) return;
      p.style.width = `${on.offsetWidth}px`;
      p.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    };
    place();
    // The buttons change size with the font arriving, the phone turning or larger text.
    const watch = new ResizeObserver(place);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [value]);
  return (
    <div
      ref={box}
      className="relative inline-flex max-w-full flex-wrap justify-center rounded-[24px] bg-secondary p-1"
      role="group"
    >
      <span
        ref={pill}
        aria-hidden
        hidden
        className="absolute left-0 top-0 h-10 rounded-full bg-card shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] transition-[transform,width] duration-[420ms] ease-[var(--spring)]"
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "tap relative h-10 min-w-12 rounded-full px-3.5 text-sm transition-colors duration-200 max-[359px]:px-2.5",
            o.value === value ? "font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Waiting for a page: the coin flips, rests a moment, and flips again. */
export function Spinner() {
  const group = useRef<SVGGElement>(null);
  // Layout: it has to stop the moment the coin leaves the page, not a frame later.
  useLayoutEffect(() => {
    let was: string[] = [];
    const draw = (t: number) => {
      const p = Math.min(1, (t % 1.1) / 0.75);
      const up = 4 * p * (1 - p);
      const layers = [
        `<defs>${SEAL_DEFS}</defs>`,
        `<ellipse cx="0" cy="38" rx="${20 - up * 8}" ry="3.5" fill="#808080" opacity="${0.4 - up * 0.2}"/>`,
        coin(0, -34 * up, 28, p * Math.PI * 4),
      ];
      showLayers(group.current!, was, layers);
      was = layers;
    };
    draw(0);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const began = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      draw(Math.max(0, now - began) / 1000);
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-[50vh] items-center justify-center"
    >
      <svg aria-hidden viewBox="-40 -72 80 116" className="h-28 w-20">
        <g ref={group} />
      </svg>
    </div>
  );
}

/** A label for who-owes-whom amounts. Positive = you get back. */
export function Balance({ amount, className }: { amount: number; className?: string }) {
  const exact = r2(amount);
  if (exact === 0)
    return <span className={cn("num text-muted-foreground", className)}>Settled</span>;
  return (
    <span className={cn("num font-medium", exact > 0 ? "text-gain" : "text-owe", className)}>
      {exact > 0 ? "+" : "−"}
      {inr(Math.abs(exact))}
    </span>
  );
}
