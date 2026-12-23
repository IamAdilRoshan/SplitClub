/**
 * The seal’s intro, from the first splash to sign-in, as one unbroken scene. Everything is drawn
 * from the moment `t`, as SVG text in layers; seal-intro.tsx puts it on screen. First tried out
 * in design/seal-acting.
 */
import { acts, ringBehind, sealLater } from "./seal-acts";
import {
  at,
  clamp,
  coin,
  drops,
  E,
  INK,
  K,
  letterWidths,
  LIME,
  N,
  PEOPLE,
  pool,
  ring,
  rnd,
  seal,
  SEAL_DEFS,
  star,
  W,
  win,
  wob,
  type Pose,
  type View,
} from "./seal-parts";

export type { View };
export type Frame = { camera: string; layers: string[] };

export const HOLD = 9;
/** Each scene plays up to its stop and waits there for a tap. */
export const STOPS = [HOLD, 13.4, 16.45, 19.9, 23];
/** When each scene’s words come in, and when they go. */
export const WORDS = [
  [7.4, 9.05],
  [11.1, 13.45],
  [14.3, 16.5],
  [17, 19.95],
  [20.9, 23.05],
] as const;
export const COVERED = 24.3; // nothing but lime: the next screen can go in behind
export const END = 24.95; // the lime has fallen away

// ---------- the story ----------
const SPLIT = [187, 232] as const,
  LAND = [6.86, 6.78, 6.94],
  sway = (t: number) => Math.sin((t - 4.3) * 6.2);
function sealAt(t: number, u: number, calm: number): Pose {
  if (t >= 9.95) return sealLater(t, u, calm);
  const bal = win(t, 4.3, 5.75, 0.3),
    wave =
      win(t, 7.05, 9.3, 0.3) * (t < HOLD ? 1 : calm * clamp(Math.sin((u - HOLD) * 1.15 + 1.2) * 3));
  const blink = [2.95, 4.05, 8.1].reduce(
    (m, b) => Math.min(m, clamp(Math.abs(t - b) / 0.09)),
    t < HOLD ? 1 : clamp(Math.abs(((u - HOLD) % 3.4) - 1.9) / 0.09),
  );
  return {
    wave,
    x: 187,
    y:
      W +
      K(t, [
        [1.45, 330],
        [1.95, 148, "back"],
        [3.05, 148],
        [3.28, 212, "io"],
        [3.62, 14, "o"],
        [3.95, 44],
        [5.6, 44],
        [5.78, 66],
        [5.96, 32, "o"],
        [6.3, 44],
        [9.42, 44],
        [9.58, 22, "o"],
        [9.95, 380, "i"],
      ]) +
      (t > 3.9 && t < 9.4 ? 3 * Math.sin(u * 2.4) : 0),
    lean:
      bal * 9 * sway(t) +
      5 * wob(t, 3.4, 1.8, 3.2) +
      wave * 3.5 * Math.sin(u * 5.5) +
      K(t, [
        [9.42, 0],
        [9.9, 14],
      ]),
    bend: -bal * 7 * Math.sin((t - 4.3) * 6.2 - 0.55),
    fx:
      K(t, [
        [2.05, 0],
        [2.22, -40],
        [2.5, -40],
        [2.7, 38],
        [2.95, 38],
        [3.1, 0],
        [6.6, 0],
        [6.75, -20],
        [6.9, -20],
        [7.05, 18],
        [7.2, 18],
        [7.45, 0],
      ]) +
      bal * 8 * sway(t),
    fy: K(t, [
      [3.3, 0],
      [3.5, -72, "o"],
      [7.1, -72],
      [7.5, 0],
      [9.42, 0],
      [9.6, 26],
    ]),
    lookX: K(t, [
      [2.05, 0],
      [2.22, -1.4],
      [2.5, -1.4],
      [2.7, 1.4],
      [2.95, 1.4],
      [3.1, 0],
    ]),
    lookY: K(t, [
      [3.4, 0],
      [3.5, -1],
      [6.7, -1],
      [6.9, 0],
    ]),
    eye: blink,
    happy: win(t, 7.4, 8.3, 0.01) || t > 9.35 ? 1 : 0,
    mouth:
      K(t, [
        [3.3, 0.35],
        [3.5, 1.05, "o"],
        [4.2, 1],
        [4.4, 0.28],
        [5.75, 0.28],
        [5.95, 1.1, "o"],
        [6.6, 0.7],
        [6.9, 1],
      ]) + (wave ? 0.08 * Math.sin(u * 9) : 0),
    armR:
      K(t, [
        [3.3, 100],
        [3.6, -4, "back"],
        [4.2, 38],
        [5.7, 38],
        [5.9, 0, "o"],
        [6.6, 62],
        [7.05, 4, "back"],
        [9.4, 4],
        [9.55, -14],
      ]) +
      bal * 20 * Math.sin((t - 4.3) * 6.2 + 2.6) +
      wave * 17 * Math.sin(u * 11),
    armL:
      K(t, [
        [3.3, 100],
        [3.6, -4, "back"],
        [4.2, 38],
        [5.7, 38],
        [5.9, 0, "o"],
        [6.6, 60],
        [9.4, 60],
        [9.55, -14],
      ]) +
      bal * 20 * Math.sin((t - 4.3) * 6.2 - 0.4) +
      (t > 6.6 && t < 9.4 ? 5 * Math.sin(u * 2.7) : 0),
    tail: 9 * Math.sin(u * 4),
  };
}
/** The big coin at any moment, or nothing. `deep` = still behind the water's edge. */
function coinAt(
  t: number,
  u: number,
  calm: number,
): [number, number, number, number, number, boolean] | null {
  const p = sealAt(t, u, calm),
    nose = at(p, 331 + p.fx * 1.18, 135 + p.fy * 1.62),
    R = 33,
    hx = nose[0],
    hy = nose[1] - R + 1;
  if (t < 1.02) {
    const q = clamp((t - 0.2) / 0.65);
    return [187, -50 + q * q * (W + 50) + (t > 0.85 ? (t - 0.85) * 420 : 0), R, q * 9.4, 0, true];
  }
  if (t > 3.34 && t < 4.3) {
    const q = (t - 3.34) / 0.96,
      y0 = W - 40;
    return [187, y0 + (hy - y0) * q - 4 * 250 * q * (1 - q), R, q * Math.PI * 6, 0, t < 3.5];
  }
  if (t >= 4.3 && t < 5.92)
    return [hx, hy + 3 * wob(t, 4.3, 4, 6), R, 0, p.lean * 1.5 + 10 * wob(t, 4.3, 3, 4), false];
  if (t >= 5.92 && t < 6.35) {
    const q = E.o((t - 5.92) / 0.43);
    return [187, hy + (SPLIT[1] - hy) * q, R + q * 7, q * Math.PI * 4, 0, false];
  }
  return null;
}
const SPOTS: [number, number][] = [
    [65, 236],
    [187, 186],
    [310, 236],
  ],
  FACE = 0.45; // the portraits
const SKY = [
  ["#a884fa", "#c9abff", "#f0dcff"],
  ["#6f8cff", "#a3b7ff", "#e2e9ff"],
  ["#ff74b8", "#ffa6d3", "#ffe3f1"],
  ["#45c4dc", "#8fe3ea", "#e2fbf5"],
  ["#ff9f45", "#ffc474", "#ffefd2"],
];
/** The sky changes colour as each scene begins. */
function sky(t: number, stop: number) {
  const n = K(t, [
    [9.7, 0],
    [10.6, 1],
    [13.7, 1],
    [14.4, 2],
    [16.8, 2],
    [17.5, 3],
    [20.3, 3],
    [21, 4],
  ]);
  const i = Math.min(SKY.length - 2, Math.floor(n));
  const part = (hex: string, k: number) => parseInt(hex.slice(1 + k * 2, 3 + k * 2), 16);
  const rgb = [0, 1, 2].map((k) => {
    const a = part(SKY[i]![stop]!, k);
    const mid = a + (part(SKY[i + 1]![stop]!, k) - a) * (n - i);
    // Through a paler sky on the way, or two bright colours make mud.
    return Math.round(mid + (255 - mid) * 0.45 * Math.sin(Math.PI * (n - i)));
  });
  return `rgb(${rgb.join(" ")})`;
}

/** `wipe`, 0 to 1: a wave of lime that comes up and goes down, to go back a scene behind it. */
export function frame(t: number, u: number, calm: number, v: View, wipe = 0): Frame {
  if (t > COVERED) {
    // Everything is lime by now. It falls away and leaves the next screen.
    const drop = K(t, [
      [COVERED, v.y - N - 60],
      [END, v.y + v.h - N + 40, "i"],
    ]);
    return { camera: "", layers: [pool(t, u, v, N, 6, 1, drop, LIME, "#f1ffc2")] };
  }
  const p = sealAt(t, u, calm),
    c = coinAt(t, u, calm);
  // A short trail of where the coin just was, only while it moves fast.
  let trail = "";
  if (c)
    for (let k = 4; k > 0; k--) {
      const b = coinAt(t - k * 0.022, u, calm);
      if (b && Math.hypot(b[0] - c[0], b[1] - c[1]) > k * 5)
        trail += `<circle cx="${b[0]}" cy="${b[1]}" r="${b[2] * (1 - k * 0.09)}" fill="#ffd45e" opacity="${0.3 - k * 0.055}"/>`;
    }
  const big = c ? coin(c[0], c[1], c[2], c[3], c[4]) : "";
  // The camera follows the seal to the right, so the friends slide away.
  const away = 460 * E.i(clamp((t - 9.55) / 0.75));
  // Each third of the coin flies to its place, growing, and turns over into a friend.
  const cast = SPOTS.map(([x, y], i) => {
    if (t < 6.35 || t > 10.3) return "";
    const q = clamp((t - 6.35) / (LAND[i]! - 6.35)),
      path = (k: number) => {
        const e = E.o(k);
        return [
          SPLIT[0] + (x - SPLIT[0]) * e,
          SPLIT[1] + (y - SPLIT[1]) * e - 34 * Math.sin(Math.PI * k),
        ] as const;
      };
    const [X, Y] = path(q),
      float = 2.4 * Math.sin(u * 1.7 + i * 2.1) * clamp((t - LAND[i]!) / 0.6),
      turn = E.io(clamp((t - LAND[i]! + 0.12) / 0.42)),
      r = 26 + 21 * E.io(q);
    let out = "";
    if (q < 1)
      for (let k = 4; k > 0; k--) {
        const [a, b2] = path(clamp(q - k * 0.05));
        out += `<circle cx="${a}" cy="${b2}" r="${r * (1 - k * 0.1)}" fill="#ffd45e" opacity="${0.26 - k * 0.05}"/>`;
      }
    if (turn < 0.5) return out + coin(X, Y, r, q * Math.PI * 4 + turn * Math.PI); // two whole spins, then the turn
    const d = t - LAND[i]! - 0.3,
      look = {
        lx: K(t, [
          [7.2, [0.9, 0, -0.9][i]!],
          [8, 0],
        ]),
        ly: K(t, [
          [7.2, 0.8],
          [8, 0],
        ]),
        eye:
          t < HOLD
            ? clamp(Math.abs(t - 7.35 - i * 0.21) / 0.08)
            : clamp(Math.abs(((u - HOLD + i * 1.3) % 4.7) - 2.2) / 0.08),
        joy: K(t, [
          [7.25 + i * 0.09, 0.15],
          [7.45 + i * 0.09, 1, "o"],
          [8.3 + i * 0.1, 1],
          [8.5 + i * 0.1, 0.45],
        ]),
      };
    const hop = 1 + 0.1 * wob(t, LAND[i]! + 0.28, 1.9, 5),
      badge = E.back(clamp((d - 0.12) / 0.3)),
      tag = E.back(clamp((d - 0.22) / 0.3)),
      sum = Math.round(168 * E.o(clamp((d - 0.22) / 0.6)));
    return `<g transform="translate(${x - away} ${y + float})"><g transform="scale(${Math.sin((turn - 0.5) * Math.PI) * FACE * hop} ${FACE * hop})">${PEOPLE.draw(i, look)}</g>${badge > 0 ? `<g transform="translate(34 28) scale(${badge})"><circle r="16.5" fill="#fff"/>${coin(0, 0, 13.5, 0)}</g>` : ""}${tag > 0 ? `<g transform="translate(0 65) scale(${tag})"><rect x="-30" y="-13" width="60" height="27" rx="13.5" fill="#fff"/><text y="5.5" text-anchor="middle" font-size="15.5" font-weight="700" fill="${INK}" >₹${sum}</text></g>` : ""}</g>`;
  });
  const b = (t - 6.35) / 0.5,
    burst =
      b > 0 && b < 1
        ? `<circle cx="${SPLIT[0]}" cy="${SPLIT[1]}" r="${26 + E.o(b) * 58}" fill="none" stroke="#fff" stroke-width="${10 * (1 - b)}"/><circle cx="${SPLIT[0]}" cy="${SPLIT[1]}" r="${44 * (1 - b)}" fill="#fff" opacity="${1 - b}"/>${Array.from(
            { length: 14 },
            (_, i) => {
              const a = (i * 25.7 * Math.PI) / 180,
                d = 34 + E.o(b) * (50 + rnd(i, 3) * 46);
              return star(
                SPLIT[0] + Math.cos(a) * d,
                SPLIT[1] + Math.sin(a) * d + 30 * b * b,
                (1 - b) * (0.5 + rnd(i, 5) * 0.7),
                i * 40 + b * 160,
                i % 2 ? "#ffd45e" : "#fff",
              );
            },
          ).join("")}`
        : "";
  const glow = E.o(clamp((t - 3.4) / 0.7)),
    fadeOut = t > 9.5 ? clamp((9.8 - t) / 0.25) : 1;
  const rays = glow
    ? `<g transform="translate(187 400) rotate(${u * 5})" opacity="${0.2 * glow}">${Array.from({ length: 12 }, (_, i) => `<path d="M0 0L-34 -520L34 -520Z" transform="rotate(${i * 30})" fill="url(#so-ry)"/>`).join("")}</g>`
    : "";
  const dust = Array.from({ length: 16 }, (_, i) => {
    const y = 540 - ((u * (7 + rnd(i, 2) * 10) + rnd(i, 1) * 560) % 560);
    return `<circle cx="${rnd(i, 3) * 375 + 6 * Math.sin(u + i)}" cy="${y}" r="${1 + rnd(i, 4) * 2.4}" fill="#fff" opacity="${0.5 * Math.sin((Math.PI * y) / 560)}"/>`;
  }).join("");
  const stars = (
    [
      [34, 336, 1.1],
      [340, 350, 1.4],
      [30, 432, 0.8],
      [350, 420, 0.9],
    ] as [number, number, number][]
  )
    .map(([x, y, q], i) =>
      star(
        x,
        y,
        q * clamp((t - 3.7 - i * 0.1) / 0.3) * (1 + 0.25 * Math.sin(u * 5 + i * 2)),
        8 * Math.sin(u * 2 + i),
      ),
    )
    .join("");
  const letters = [..."SplitClub"];
  const wide = letterWidths(letters);
  let run = -wide.reduce((a, b) => a + b) / 2;
  const title =
    t > 7 && t < 10
      ? `<g opacity="${fadeOut}">${letters
          .map((ch, i) => {
            const q = E.back(clamp((t - 7.05 - i * 0.035) / 0.4)),
              x = 187.5 + run;
            run += wide[i]!;
            return `<text x="${x}" y="${92 + (1 - q) * 34}" opacity="${clamp((t - 7.05 - i * 0.035) / 0.15)}" font-size="44" font-weight="700" fill="${INK}">${ch}</text>`;
          })
          .join("")}</g>`
      : "";
  const rise = -K(t, [
    [23.6, 0],
    [COVERED, N - v.y + 70],
  ]);
  // The camera starts close, eases back as the seal bursts out, and leans in for the trick.
  const zoom = K(t, [
      [0, 1.22],
      [1.2, 1.16],
      [3.1, 1.3],
      [3.7, 1, "o"],
      [4.4, 1],
      [5.6, 1.07],
      [6.2, 1.02, "o"],
      [7, 1],
      [11.3, 1],
      [12, 1.16],
      [13.7, 1.16],
      [14.2, 1],
    ]),
    cy = K(t, [
      [0, 470],
      [3.1, 520],
      [3.7, 420],
      [11, 420],
      [12, 590],
      [13.7, 590],
      [14.2, 420],
    ]),
    shake = 7 * wob(t, 3.38, 9, 7) + 4 * wob(t, 0.85, 9, 9) + 5 * wob(t, 11.2, 9, 8);
  const defs = `<linearGradient id="so-bg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${sky(t, 0)}"/><stop offset=".42" stop-color="${sky(t, 1)}"/><stop offset=".68" stop-color="${sky(t, 2)}"/></linearGradient><linearGradient id="so-beam" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c6e55f" stop-opacity="0"/><stop offset="1" stop-color="#c6e55f" stop-opacity=".75"/></linearGradient><radialGradient id="so-sun"><stop stop-color="#fff" stop-opacity=".85"/><stop offset=".55" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><linearGradient id="so-ry" x1="0" y1="1" x2="0" y2="0"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="so-w0" gradientUnits="userSpaceOnUse" x1="0" y1="${W + rise - 10}" x2="0" y2="${W + rise + 90}"><stop stop-color="#8fbb35"/><stop offset="1" stop-color="#9cc93c"/></linearGradient><linearGradient id="so-w1" gradientUnits="userSpaceOnUse" x1="0" y1="${W + rise}" x2="0" y2="${W + rise + 110}"><stop stop-color="#bfe352"/><stop offset="1" stop-color="#a6d13f"/></linearGradient><linearGradient id="so-w2" gradientUnits="userSpaceOnUse" x1="0" y1="${N + rise}" x2="0" y2="${N + rise + 210}"><stop stop-color="#d6f272"/><stop offset=".5" stop-color="#c6e55f"/><stop offset="1" stop-color="#c6e55f"/></linearGradient><radialGradient id="so-dr" cx=".4" cy=".3"><stop stop-color="#f6ffd0"/><stop offset="1" stop-color="#bfe352"/></radialGradient>
  ${SEAL_DEFS}${PEOPLE.defs}`;
  return {
    camera: `translate(${187.5 + shake} ${cy + shake * 0.6}) scale(${zoom}) translate(-187.5 ${-cy})`,
    layers: [
      `<defs>${defs}</defs>`,
      `<rect x="${v.x - 60}" y="${v.y - 60}" width="${v.w + 120}" height="${v.h + 120}" fill="url(#so-bg)"/>`,
      `<circle cx="187" cy="400" r="${250 * glow}" fill="url(#so-sun)"/>${rays}`,
      dust,
      stars,
      ringBehind(t),
      pool(t, u, v, W, -13, 1.8, rise * 1.02, "url(#so-w0)"),
      trail,
      c?.[5] ? big : "",
      t > 1.4 && !(t > 10 && t < 10.4) && t < 23.75 ? seal(p) : "",
      c && !c[5] ? big : "",
      pool(t, u, v, W, 6, 0, rise, "url(#so-w1)", "#e6f9a0"),
      (t > 1.9 && t < 9.6) || (t > 11.5 && t < 23.4) ? ring(p.x, W + 24, 112, u, 0) : "",
      drops(t, W),
      burst,
      ...cast,
      ...acts(t, u, p),
      pool(t, u, v, N, 6, 1, rise, "url(#so-w2)", "#f1ffc2"),
      title,
      wipe > 0
        ? pool(
            t,
            u,
            v,
            N,
            6,
            1,
            K(wipe, [
              [0, 20],
              [0.5, v.y - N - 70],
              [1, 20],
            ]),
            LIME,
            "#f1ffc2",
          )
        : "",
    ],
  };
}
