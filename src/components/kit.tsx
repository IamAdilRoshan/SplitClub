import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useRouter } from "@tanstack/react-router";
import { ChevronLeft, Loader2, X } from "lucide-react";
import { avatarSrc } from "@/lib/avatar";
import { useSharedFace } from "@/lib/faces";
import { cn } from "@/lib/utils";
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
    "press inline-flex items-center justify-center gap-2 rounded-full font-medium disabled:opacity-50 disabled:pointer-events-none",
    size === "md" ? "h-11 px-5 text-[15px]" : "h-9 px-4 text-sm",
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

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("card", className)}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-medium text-muted-foreground">{children}</h2>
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
    <header className="flex items-center gap-2 pb-4 pt-2">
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
          className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-foreground hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
      )}
      <h1 className="flex-1 truncate text-2xl font-bold">{title}</h1>
      {action}
    </header>
  );
}

const AVATAR_TINTS = ["#c6a6ff", "#d3f564", "#ffbd59", "#8fa3ff", "#ff7ac8", "#5fe0cf"];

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
  // The first letter or number of each word: a leading "@" or emoji is not an initial.
  const words = name.split(/\s+/).flatMap((w) => w.match(/[\p{L}\p{N}]/u) ?? []);
  const initials = words.slice(0, 2).join("").toUpperCase() || "?";
  const tint = AVATAR_TINTS[(initials.charCodeAt(0) || 0) % AVATAR_TINTS.length];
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
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-[#101014]"
      style={{ width: size, height: size, background: tint, fontSize: size * 0.38 }}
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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Android back closes the sheet instead of leaving the screen.
    openSheets.push(onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = openSheets.lastIndexOf(onClose);
      if (i >= 0) openSheets.splice(i, 1);
    };
  }, [open, onClose]);

  if (!open) return null;
  // Portal to <body>: a sheet inside an animated section would otherwise be trapped under
  // the tab bar (animations create their own stacking layer).
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px] animate-in fade-in duration-200"
        onClick={onClose}
      />
      <div className="hero relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-in fade-in slide-in-from-bottom-10 duration-300 ease-out sm:rounded-b-[24px]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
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
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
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
  return (
    <div className="inline-flex rounded-full bg-secondary p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-10 min-w-10 rounded-full px-3.5 text-sm transition-colors duration-200 max-[359px]:px-2.5",
            o.value === value
              ? "bg-card font-medium text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
              : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  );
}

/** A label for who-owes-whom amounts. Positive = you get back. */
export function Balance({ amount, className }: { amount: number; className?: string }) {
  const rounded = Math.round(amount);
  if (rounded === 0)
    return <span className={cn("num text-muted-foreground", className)}>Settled</span>;
  return (
    <span
      className={cn("num font-medium", rounded > 0 ? "text-gain" : "text-destructive", className)}
    >
      {rounded > 0 ? "+" : "−"}₹{Math.abs(rounded).toLocaleString("en-IN")}
    </span>
  );
}
