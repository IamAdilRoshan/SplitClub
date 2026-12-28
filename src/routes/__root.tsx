import { buttonClass } from "@/components/kit";
import {
  Outlet,
  Link,
  createRootRoute,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you’re looking for doesn’t exist or has been moved.
        </p>
        <div className="mt-6">
          <Link to="/" className={buttonClass("primary")}>
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn’t load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This screen hit a problem. Your saved bills aren’t affected. Try again, or go home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0b0b0d" },
      // Opened from the Home Screen, it runs on its own, without Safari’s bars.
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "SplitClub" },
      { title: "SplitClub — split restaurant bills over UPI" },
      {
        name: "description",
        content: "Add a bill, share the code, and get paid back on UPI.",
      },
      { property: "og:title", content: "SplitClub" },
      {
        property: "og:description",
        content: "Split restaurant bills by what each person actually ate, and settle over UPI.",
      },
      { property: "og:type", content: "website" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    // The boot script sets data-theme before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT + OPENING_BOOT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { DataProvider } from "@/context/DataContext";
import { THEME_BOOT, useTheme } from "@/lib/theme";
import { useAndroidBack } from "@/hooks/use-android-back";
import { useAppLinks } from "@/hooks/use-app-links";
import { useSharedImage } from "@/hooks/use-shared-image";
import { useUpdateNotice } from "@/hooks/use-update-notice";
import { AppLock } from "@/components/app-lock";
import { Opening } from "@/components/opening";
import { PaidFlow } from "@/components/paid-flow";
import { QrCamera } from "@/components/qr-camera";
import { FeelToasts } from "@/components/feel-toasts";
import { startHaptics } from "@/lib/haptics";
import { startWebApp } from "@/lib/install";
import { OPENING_BOOT } from "@/lib/seal-opening";

if (typeof window !== "undefined") {
  startWebApp();
  startHaptics();
}

function RootComponent() {
  const { theme } = useTheme();
  useAndroidBack();
  useUpdateNotice();
  useAppLinks();
  useSharedImage();
  const router = useRouter();

  // Screen readers and keyboards follow to the new screen, unless it took focus itself.
  useEffect(
    () =>
      router.subscribe("onResolved", ({ fromLocation, toLocation }) => {
        if (!fromLocation || fromLocation.pathname === toLocation.pathname) return;
        setTimeout(() => {
          if (document.activeElement !== document.body) return;
          const main = document.querySelector("main");
          if (!main) return;
          main.tabIndex = -1;
          main.focus({ preventScroll: true });
        }, 100);
      }),
    [router],
  );

  // Clock and battery icons follow the app’s theme, which may differ from the phone’s.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const style = theme === "light" ? SystemBarsStyle.Light : SystemBarsStyle.Dark;
    void SystemBars.setStyle({ style }).catch(() => {});
  }, [theme]);

  return (
    <AuthProvider>
      <DataProvider>
        <Outlet />
        <Opening />
      </DataProvider>
      <Toaster
        position="top-center"
        theme={theme}
        mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 16px)" }}
      />
      <FeelToasts />
      <PaidFlow />
      <QrCamera />
      <AppLock />
    </AuthProvider>
  );
}
