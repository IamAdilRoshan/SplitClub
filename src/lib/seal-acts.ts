/**
 * What happens after the opening, without a cut: the seal leaps out with the bill, the bill
 * tears into what each friend had, those turn into coins on its nose, and the coins roll out
 * into the spending ring. Times are on the same clock as seal-scene.ts.
 */
import {
  at,
  coin,
  clamp,
  E,
  INK,
  K,
  PEOPLE,
  rnd,
  star,
  W,
  win,
  wob,
  type Pose,
} from "./seal-parts";

const ROWS = [
  ["Biryani", 264],
  ["Chicken 65", 180],
  ["Coke", 60],
] as const;
const SPOTS = [
  [66, 280],
  [187, 238],
  [309, 280],
] as const;
const TORN = 14.25; // the bill comes apart
const TAGGED = [15.05, 15.15, 15.25]; // each piece reaches its friend
const PAID = [17.25, 17.55, 17.85]; // each coin lands on the nose
const TOSS = 20.45;
const RING = { x: 187, y: 400, r: 150, end: 0.7 };

const cos = (a: number) => Math.cos((a * Math.PI) / 180);
const sin = (a: number) => Math.sin((a * Math.PI) / 180);

export function sealLater(t: number, u: number, calm: number): Pose {
  const bal = win(t, 17.3, 20.3, 0.3) * (0.35 + 0.65 * calm),
    sway = Math.sin(u * 4.2),
    hi = win(t, 22.4, 23.2, 0.25) * calm * clamp(Math.sin(u * 1.15) * 3 + 1),
    clap = win(t, 15.2, 16.2, 0.2);
  const fx =
    K(t, [
      [11.4, 0],
      [11.7, 26],
      [13.5, 26],
      [13.8, 0],
      [14.4, 0],
      [14.6, -22],
      [14.8, -22],
      [15, 22],
      [15.2, 22],
      [15.45, 0],
      [20.75, 0],
      [20.95, -34],
      [21.4, 0],
      [21.9, 34],
      [22.15, 34],
      [22.4, 0],
    ]) +
    bal * 5 * sway;
  const fy = K(t, [
    [10.5, -34],
    [11.3, 0],
    [11.7, -8],
    [12.25, -26],
    [13, 20],
    [13.25, 0],
    [13.9, 0],
    [14.1, -58],
    [15.15, -58],
    [15.45, 0],
    [16.75, 0],
    [16.95, -72],
    [20.6, -72],
    [20.95, 8],
    [21.4, -52],
    [21.9, 0],
    [23.15, 0],
    [23.3, 26],
  ]);
  return {
    wave: 0,
    x: K(t, [
      [10, 187],
      [10.01, -20],
      [10.45, 10],
      [11.2, 112, "o"],
      [13.65, 112],
      [14.15, 187],
    ]),
    y:
      W +
      K(t, [
        [10, 380],
        [10.45, 300],
        [10.82, -78, "o"],
        [11.18, 84, "i"],
        [11.42, 28, "o"],
        [11.65, 44],
        [13.55, 44],
        [13.72, 64],
        [13.9, 28, "o"],
        [14.2, 44],
        [20.15, 44],
        [20.3, 68],
        [20.48, 26, "o"],
        [20.8, 44],
        [23.15, 44],
        [23.3, 22, "o"],
        [23.68, 380, "i"],
      ]) +
      PAID.reduce((d, p) => d + 13 * Math.max(0, wob(t, p, 2.2, 7)), 0) +
      (t > 11.65 && t < 23.1 ? 3 * Math.sin(u * 2.4) : 0),
    lean:
      K(t, [
        [10.45, -36],
        [10.82, -4],
        [11.18, 20],
        [11.5, 0],
        [23.15, 0],
        [23.6, 14],
      ]) +
      bal * 4.5 * sway +
      hi * 3 * Math.sin(u * 5.5) +
      clap * 3 * Math.sin(u * 9),
    bend: -bal * 3.5 * Math.sin(u * 4.2 - 0.55),
    fx,
    fy,
    lookX: clamp(fx / 20, -1.4, 1.4),
    lookY: fy < -30 ? -1 : fy > 12 ? 0.7 : 0,
    eye: clamp(Math.abs((u % 3.4) - 1.9) / 0.09),
    happy:
      win(t, 10.5, 11.5, 0.01) ||
      win(t, 13.05, 13.25, 0.01) ||
      win(t, 15.3, 16.2, 0.01) ||
      win(t, 22.35, 22.95, 0.01) ||
      t > 23.1
        ? 1
        : 0,
    mouth:
      K(t, [
        [10.45, 1.1],
        [11.4, 0.95],
        [11.9, 0.4],
        [12.95, 0.4],
        [13.15, 1],
        [13.6, 0.5],
        [13.9, 1.1, "o"],
        [15, 0.75],
        [15.3, 1.05],
        [16.7, 0.9],
        [17.1, 0.35],
        [20.25, 0.35],
        [20.48, 1.1, "o"],
        [21.5, 0.7],
        [22.3, 1.05],
      ]) +
      hi * 0.08 * Math.sin(u * 9),
    armR:
      K(t, [
        [10.45, -14],
        [11.2, -14],
        [11.5, 6],
        [13.5, 6],
        [13.72, 34],
        [13.9, -16, "o"],
        [14.4, 40],
        [15.2, 40],
        [15.35, 12],
        [16.2, 12],
        [16.6, 40],
        [20.15, 40],
        [20.3, 62],
        [20.48, -8, "o"],
        [20.95, 52],
        [22.2, 52],
        [22.45, 6, "back"],
        [23.15, 6],
        [23.3, -14],
      ]) +
      bal * 12 * Math.sin(u * 4.2 + 2.6) +
      (hi * 17 + clap * 14) * Math.sin(u * 11),
    armL:
      K(t, [
        [10.45, -14],
        [11.2, -14],
        [11.6, 60],
        [13.55, 60],
        [13.9, -10, "o"],
        [14.4, 46],
        [15.2, 46],
        [15.35, 12],
        [16.2, 12],
        [16.6, 40],
        [20.15, 40],
        [20.3, 62],
        [20.48, -8, "o"],
        [20.95, 56],
        [23.15, 56],
        [23.3, -14],
      ]) +
      bal * 12 * Math.sin(u * 4.2 - 0.4) +
      clap * 14 * Math.sin(u * 11 + 3) +
      (t > 11.6 ? 3 * Math.sin(u * 2.7) : 0),
    tail: 9 * Math.sin(u * 4),
  };
}

/** The tip of the raised flipper, which holds the bill. */
function hand(p: Pose) {
  const dx = 562 - 478,
    dy = 78 - 238;
  return at(
    p,
    478 + dx * cos(p.armR) - dy * sin(p.armR),
    238 + dx * sin(p.armR) + dy * cos(p.armR),
  );
}

const words = (x: number, y: number, size: number, text: string, more = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${INK}" ${more}>${text}</text>`;

/** The bill, 152 wide, hanging down from its top edge; `h` is how far it has unrolled. */
function paper(h: number, scan: number) {
  let teeth = `M-76 0H76V${h}`;
  for (let i = 0; i < 12; i++) teeth += `L${70 - i * 13.3} ${h + (i % 2 ? 0 : 6)}`;
  const show = (y: number) => clamp((h - y - 8) / 10);
  const rows = ROWS.map(([name, price], i) => {
    const y = 74 + i * 32,
      hit = E.back(clamp((scan - (0.18 + i * 0.24)) / 0.16));
    return `<g opacity="${show(y)}"><rect x="-68" y="${y - 19}" width="136" height="28" rx="9" fill="#c6e55f" opacity="${clamp(hit)}"/>${words(-59, y, 12.5, name, 'font-weight="600"')}${words(59, y, 12.5, `₹${price}`, 'font-weight="700" text-anchor="end"')}</g>`;
  }).join("");
  const beam =
    scan > 0 && scan < 1
      ? `<g transform="translate(0 ${30 + scan * 160})"><rect x="-84" y="-26" width="168" height="26" fill="url(#so-beam)"/><rect x="-86" y="-2" width="172" height="4" rx="2" fill="#7fae12"/></g>`
      : "";
  return `<path d="M-70 6H82V${h + 8}H-70Z" fill="#23307a" opacity=".2"/><path d="${teeth}Z" fill="#fffef8" stroke="#2a2f55" stroke-width="3" stroke-linejoin="round"/>
  <g opacity="${show(30)}">${words(0, 30, 17, "Bill", 'font-weight="700" text-anchor="middle"')}</g><path d="M-60 44H60" stroke="#b9bdd8" stroke-width="2" stroke-dasharray="5 5" opacity="${show(44)}"/>${rows}
  <path d="M-60 164H60" stroke="#b9bdd8" stroke-width="2" stroke-dasharray="5 5" opacity="${show(164)}"/><g opacity="${show(188)}">${words(-59, 189, 14, "Total", 'font-weight="700"')}${words(59, 189, 17, "₹504", 'font-weight="700" text-anchor="end"')}</g>
  ${h < 205 ? `<rect x="-79" y="${h - 9}" width="158" height="17" rx="8.5" fill="#e6e6f4" stroke="#2a2f55" stroke-width="3"/>` : ""}${beam}`;
}

/** A coin seen from the side, for the pile. */
const flat = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><path d="M-25 -5V4A25 8.5 0 0 0 25 4V-5Z" fill="#c07d1c" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/><ellipse cy="-5" rx="25" ry="8.5" fill="url(#so-gc)" stroke="${INK}" stroke-width="3.4"/><ellipse cy="-5" rx="17" ry="5" fill="none" stroke="#9c6413" stroke-width="1.8"/></g>`;

const nose = (p: Pose) => at(p, 331 + p.fx * 1.18, 135 + p.fy * 1.62);
const onRing = (f: number, r = RING.r) => {
  const a = 135 + 270 * f;
  return [RING.x + r * cos(a), RING.y + r * sin(a)] as const;
};
const arc = (f: number) => {
  const [x0, y0] = onRing(0),
    [x1, y1] = onRing(Math.max(0.002, f));
  return `M${x0} ${y0}A${RING.r} ${RING.r} 0 ${f * 270 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
/** How far along the ring each coin has rolled. */
const roll = (t: number, i: number) =>
  E.io(clamp((t - 20.95 - i * 0.16) / 1.05)) * [RING.end, 0.46, 0.24][i]!;

/** The ring from Home, behind the seal. */
export function ringBehind(t: number) {
  if (t < 20.5 || t > 23.7) return "";
  const q = E.o(clamp((t - 20.5) / 0.5)) * clamp((23.65 - t) / 0.3),
    f = roll(t, 0),
    n = Math.round((4200 * f) / RING.end / 10) * 10;
  return `<g opacity="${q}"><path d="${arc(1)}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="25" stroke-linecap="round"/>${f > 0.004 ? `<path d="${arc(f)}" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round"/>` : ""}
  <g transform="translate(187.5 ${318 + (1 - q) * 14})">${words(0, 0, 31, `₹${n.toLocaleString("en-IN")}`, 'font-weight="700" text-anchor="middle"')}${words(0, 20, 13, "of ₹6,000 this month", 'font-weight="500" text-anchor="middle"')}</g></g>`;
}

/** Everything in front of the seal: always the same number of layers. */
export function acts(t: number, u: number, p: Pose): string[] {
  // ---------- the bill ----------
  let bill = "";
  if (t > 10.45 && t < TORN) {
    const [hx, hy] = hand(p),
      open = 14 + 194 * E.io(clamp((t - 11.5) / 0.65)) + 7 * wob(t, 12.1, 2.2, 5),
      go = E.io(clamp((t - 13.88) / 0.32)),
      swing = (1 - go) * (2.2 * Math.sin(u * 2.1) + 9 * wob(t, 11.5, 1.6, 3) + p.lean);
    const x = hx + 22 + (187 - hx - 22) * go,
      y = hy - 3 + (232 - hy) * go;
    bill = `<g transform="translate(${x} ${y}) rotate(${swing}) scale(${1 - 0.08 * go})">${paper(open, clamp((t - 12.3) / 0.8))}</g>`;
  }
  const d = (t - TORN) / 0.5;
  const scraps =
    d > 0 && d < 1
      ? Array.from({ length: 16 }, (_, i) => {
          const a = rnd(i, 1) * 360,
            far = 30 + E.o(d) * (60 + rnd(i, 2) * 70);
          return i % 3
            ? `<rect x="-4" y="-3" width="8" height="6" fill="#fffef8" transform="translate(${187 + cos(a) * far} ${320 + sin(a) * far + 70 * d * d}) rotate(${a + d * 500}) scale(${1.3 - d})"/>`
            : star(187 + cos(a) * far, 320 + sin(a) * far, 1.1 - d, a);
        }).join("")
      : "";

  // ---------- the friends, and what each one had ----------
  const friends = SPOTS.map(([x, y], i) => {
    const come = 14.35 + i * 0.09;
    if (t < come || t > 20.8) return "";
    const pop = E.back(clamp((t - come) / 0.38)),
      off = E.i(clamp((t - 20.15 - i * 0.05) / 0.45)) * 440,
      paid = E.back(clamp((t - PAID[i]! + 0.42) / 0.3)),
      cheer = Math.max(
        win(t, TAGGED[i]!, TAGGED[i]! + 1, 0.12),
        win(t, PAID[i]! - 0.4, PAID[i]! + 0.7, 0.12),
      ),
      look = {
        lx: [0.8, 0, -0.8][i]!,
        ly: t < 15.4 || t > 17 ? 0.7 : 0,
        eye: clamp(Math.abs(((u + i * 1.3) % 4.3) - 2.2) / 0.08),
        joy: 0.3 + 0.7 * cheer,
      };
    const hop = pop * (1 + 0.09 * wob(t, TAGGED[i]!, 1.9, 5));
    return `<g transform="translate(${x} ${y - off + 2.4 * Math.sin(u * 1.7 + i * 2.1)})"><g transform="scale(${0.42 * hop})">${PEOPLE.draw(i, look)}</g>${paid > 0 ? `<g transform="translate(32 26) scale(${paid})"><circle r="15.5" fill="#fff"/><circle r="12.5" fill="#1fa35b"/><path d="M-5.5 0L-1.5 4.5L6 -4.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g>` : ""}</g>`;
  });
  const pieces = ROWS.map(([name, price], i) => {
    const [sx, sy] = SPOTS[i]!,
      turn = 16.72 + i * 0.28; // when it turns into a coin
    if (t < TORN || t > turn + 0.13) return "";
    const q = E.io(clamp((t - 14.62 - i * 0.1) / 0.43)),
      gap = E.o(clamp((t - TORN) / 0.25)),
      x0 = 187 + [-9, 11, -5][i]! * gap,
      y0 = 232 + (74 + i * 32 - 5) * 0.92 + (i - 1) * 13 * gap,
      ty = sy + 64;
    const x = x0 + (sx - x0) * q,
      y = y0 + (ty - y0) * q - 46 * Math.sin(Math.PI * q),
      tap = win(t, 14.32 + i * 0.09, 14.62 + i * 0.1, 0.08),
      flip = 1 - E.i(clamp((t - turn) / 0.13)),
      land = 1 + 0.12 * wob(t, TAGGED[i]!, 2.2, 6),
      w = 68 - 21 * q,
      read = `opacity="${clamp(Math.abs(q - 0.5) * 5 - 0.4)}"`;
    return `<g transform="translate(${x} ${y}) rotate(${[-7, 5, -4][i]! * gap * (1 - q) + 8 * Math.sin(Math.PI * q)}) scale(${flip * land} ${land * (1 + tap * 0.08)})"><rect x="${-w}" y="${-14 - 5 * q}" width="${w * 2}" height="${28 + 10 * q}" rx="${7 + 6 * q}" fill="${tap > 0.3 ? "#c6a6ff" : "#fffef8"}" stroke="#2a2f55" stroke-opacity="${1 - q}" stroke-width="2.4"/>${words(-58 * (1 - q), 4.5 - 7.5 * q, 12.5 - 1.5 * q, name, `font-weight="600" text-anchor="${q > 0.5 ? "middle" : "start"}" ${read}`)}${words(58 * (1 - q), 4.5 + 7.5 * q, 12.5 + 2.5 * q, `₹${price}`, `font-weight="700" text-anchor="${q > 0.5 ? "middle" : "end"}" ${read}`)}</g>`;
  });

  // ---------- the coins ----------
  const [nx, ny] = nose(p),
    lifted = clamp((t - TOSS) / 0.5);
  const coins = SPOTS.map(([sx, sy], i) => {
    const from = 16.85 + i * 0.28;
    if (t < from || t > 23.65) return "";
    const pile = [nx + p.lean * i * 0.7 + 2 * wob(t, PAID[i]!, 3, 4), ny - 7 - i * 11] as const;
    if (t < PAID[i]!) {
      const q = (t - from) / (PAID[i]! - from),
        e = E.io(q);
      return coin(
        sx + (pile[0] - sx) * e,
        sy + 64 + (pile[1] - sy - 64) * e - 92 * Math.sin(Math.PI * q),
        21,
        q * Math.PI * 4,
      );
    }
    if (t < TOSS) return flat(pile[0], pile[1]);
    const [rx, ry] = onRing(0),
      go = clamp((t - TOSS) / (0.5 + i * 0.16));
    if (go < 1) {
      const e = E.io(go);
      return coin(
        pile[0] + (rx - pile[0]) * e,
        pile[1] + (ry - pile[1]) * e - (150 - i * 26) * Math.sin(Math.PI * go),
        21 - 4 * go,
        go * Math.PI * 4,
      );
    }
    // Rolls along the ring, turning as it goes.
    const f = roll(t, i),
      [x, y] = onRing(f);
    return `<g opacity="${clamp((23.6 - t) / 0.25)}">${coin(x, y, 17 * (1 + 0.15 * wob(t, 20.95 + i * 0.16 + 1.05, 2.2, 6)), 0, f * 1500 - [RING.end, 0.46, 0.24][i]! * 1500)}</g>`;
  });
  const sum = ROWS.reduce((n, [, price], i) => n + price * E.o(clamp((t - PAID[i]!) / 0.25)), 0),
    shown = E.back(clamp((t - 17.1) / 0.3)) * clamp((20.4 - t) / 0.2) * (1 - lifted);
  const total =
    t > 17.1 && shown > 0
      ? `<g transform="translate(187.5 583) scale(${shown * PAID.reduce((k, x) => k + 0.12 * Math.max(0, wob(t, x, 2.4, 6)), 1)})"><rect x="-98" y="-19" width="196" height="38" rx="19" fill="${INK}"/><text x="-80" y="5" font-size="13.5" font-weight="500" fill="#fff">You got back</text><text x="80" y="6.5" font-size="18" font-weight="700" fill="#d3f564" text-anchor="end">₹${Math.round(sum)}</text></g>`
      : "";
  return [bill, scraps, ...friends, ...pieces, ...coins, total];
}
