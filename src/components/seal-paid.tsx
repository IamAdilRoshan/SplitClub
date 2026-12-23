import { useEffect, useRef } from "react";
import { paidSeal } from "@/lib/seal-parts";
import { showLayers } from "@/lib/svg-layers";

/** The seal comes up from the bottom of the paid screen and catches the coin on its nose. */
export default function SealPaid() {
  const group = useRef<SVGGElement>(null);
  useEffect(() => {
    let was: string[] = [];
    const draw = (t: number) => {
      const layers = paidSeal(t);
      showLayers(group.current!, was, layers);
      was = layers;
    };
    // Reduced motion: a still, with the coin caught.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return draw(2);
    const began = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      draw(Math.max(0, now - began) / 1000);
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <svg
      aria-hidden
      viewBox="0 0 375 262"
      className="absolute bottom-0 h-[34vh] w-full overflow-visible"
      preserveAspectRatio="xMidYMax meet"
    >
      <g ref={group} />
    </svg>
  );
}
