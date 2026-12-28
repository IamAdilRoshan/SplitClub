import { useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { below, CLEARS, opening, openingView, SHOWS, wave } from "@/lib/seal-opening";
import { showLayers } from "@/lib/svg-layers";

const PATIENCE = 3; // seconds to wait for the bills before showing Home without them

/** Covers the app as it opens: the seal catches a coin, then a wave uncovers the first screen. */
export function Opening() {
  const [on, setOn] = useState(false);
  // The boot script has decided by now; the server’s copy of the page can’t know.
  useLayoutEffect(() => setOn("opening" in document.documentElement.dataset), []);
  return on ? <Scene onDone={() => setOn(false)} /> : null;
}

function Scene({ onDone }: { onDone: () => void }) {
  const { loading, isMember } = useAuth();
  const { ready } = useData();
  const state = useRef({ signedIn: false, ready: false, onDone });
  state.current = { signedIn: !loading, ready: !loading && (!isMember || ready), onDone };
  const svg = useRef<SVGSVGElement>(null);
  const clip = useRef<SVGPathElement>(null);
  const edge = useRef<SVGPathElement>(null);
  const scene = useRef<SVGGElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let view = openingView(window.innerWidth, window.innerHeight);
    let was: string[] = [];
    let raf = 0;
    let last = 0;
    let t = 0;
    let left = 0; // seconds since it began to clear; 0 while it still covers

    const draw = () => {
      const layers = opening(still ? 2 : t, view);
      showLayers(scene.current!, was, layers);
      was = layers;
      const p = Math.min(1, left / CLEARS);
      if (still) return void (svg.current!.style.opacity = String(1 - p));
      const y = left ? -30 + (view.h + 60) * p * p : -90;
      const line = wave(view, y, t, 14);
      clip.current!.setAttribute("d", below(view, line));
      edge.current!.setAttribute("d", line);
      // The scene sinks slower than the wave, so it reads as being washed away.
      scene.current!.setAttribute("transform", `translate(0 ${Math.max(0, y * 0.55)})`);
    };
    const resize = () => {
      view = openingView(window.innerWidth, window.innerHeight);
      svg.current!.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
      draw();
    };
    const step = (now: number) => {
      // A slow frame or a trip to another app must not skip the seal.
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      t += dt;
      const s = state.current;
      if (left) left += dt;
      else if (t >= SHOWS && (s.ready || (s.signedIn && t >= PATIENCE))) {
        left = dt || 0.001;
        delete root.dataset["opening"]; // the page takes its own colour back
        svg.current!.style.pointerEvents = "none";
      }
      draw();
      if (left >= CLEARS) return s.onDone();
      raf = requestAnimationFrame(step);
    };
    resize();
    window.addEventListener("resize", resize);
    void document.fonts?.load("700 44px Poppins"); // for the name, half a second from now
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      delete root.dataset["opening"];
    };
  }, []);

  return (
    <svg ref={svg} aria-hidden className="fixed inset-0 z-[80] h-full w-full touch-none">
      <defs>
        <clipPath id="opening-clip">
          <path ref={clip} />
        </clipPath>
      </defs>
      <g clipPath="url(#opening-clip)">
        <g ref={scene} />
      </g>
      <path ref={edge} fill="none" stroke="#c6e55f" strokeWidth="12" />
    </svg>
  );
}
