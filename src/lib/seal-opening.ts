/** The seal that greets you each time the app is opened. SVG text, like the rest of its scenes. */
import { clamp, E, INK, letterWidths, LIME, paidSeal, wob, type View } from "./seal-parts";

/**
 * Runs inline in <head>: decides once whether this is a fresh opening, and turns the page purple
 * before anything else has loaded. Not for the very first visit (the intro has its own opening),
 * a reload, or a link straight to a bill.
 */
export const OPENING_BOOT = `try{if(location.pathname==="/"&&localStorage.getItem("splitclub-welcomed")==="1"&&!sessionStorage.getItem("splitclub-opened")){sessionStorage.setItem("splitclub-opened","1");document.documentElement.dataset["opening"]="1"}}catch(e){}`;

/** The shortest showing, then how long the wave takes to clear the screen; seconds. */
export const SHOWS = 1.3;
export const CLEARS = 0.55;

/** 375 across on a phone; wider screens see more to the sides, short ones shrink it to fit. */
export function openingView(w: number, h: number): View {
  const unit = Math.max(375 / w, 740 / h);
  return { x: 187.5 - (w * unit) / 2, y: 0, w: w * unit, h: h * unit };
}

/** A wavy line across the screen. */
export function wave(v: View, y: number, t: number, size: number, phase = 0) {
  let d = "";
  for (let x = v.x - 10; x <= v.x + v.w + 10; x += 7)
    d += `${d ? "L" : "M"}${x} ${(y + size * Math.sin(x / 46 + t * 3 + phase) + (size / 2) * Math.sin(x / 21 - t * 4 + phase)).toFixed(1)}`;
  return d;
}
/** Everything below that line. */
export const below = (v: View, line: string) =>
  `${line}L${v.x + v.w + 20} ${v.h * 2 + 200}L${v.x - 20} ${v.h * 2 + 200}Z`;

const TURN = 2 * Math.PI;

/** `t` seconds in. It can stay on screen for any time: the balancing repeats without a seam. */
export function opening(t: number, v: View): string[] {
  const water = v.h * 0.675;
  const splash = Math.abs(14 * wob(t, 0.08, 1.6, 3));
  const front = wave(v, water + 16, t, 6 + splash * 0.4, 1);
  const letters = [..."SplitClub"];
  const widths = letterWidths(letters);
  let x = 187.5 - widths.reduce((a, b) => a + b) / 2;
  const name = letters.map((ch, i) => {
    const p = clamp((t - 0.5 - i * 0.03) / 0.3);
    const at = x;
    x += widths[i]!;
    return `<text x="${at}" y="${water + 128 + 34 * (1 - E.back(p))}" opacity="${clamp(p * 3)}" font-family="Poppins" font-weight="700" font-size="44" fill="${INK}">${ch}</text>`;
  });
  return [
    `<rect x="${v.x - 10}" y="-60" width="${v.w + 20}" height="${v.h * 2}" fill="#b594fc"/><path d="${below(v, wave(v, water - 16, t, 7 + splash * 0.5))}" fill="#8fbf3a"/>`,
    `<g transform="translate(0 ${water - 232})">${paidSeal(t > 8 ? 8 - TURN + ((t - 8) % TURN) : t).join("")}</g>`,
    `<path d="${below(v, front)}" fill="${LIME}"/><path d="${front}" fill="none" stroke="#f0ffc0" stroke-width="3.5"/>`,
    name.join(""),
  ];
}
