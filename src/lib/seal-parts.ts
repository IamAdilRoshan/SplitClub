/**
 * What the seal’s scenes are drawn with: three friends, the seal itself, the coin and the water.
 * Everything is SVG text. seal-scene.ts puts it together.
 */
export type Ease = "io" | "o" | "i" | "l" | "back";
export type Key = [time: number, value: number, ease?: Ease];
export type Look = { lx: number; ly: number; eye: number; joy: number };
export type Features = { brow: string; lip: string; bw?: number; lash?: boolean; beard?: string };
export type Pose = Record<
  | "x"
  | "y"
  | "lean"
  | "bend"
  | "fx"
  | "fy"
  | "lookX"
  | "lookY"
  | "eye"
  | "happy"
  | "mouth"
  | "armR"
  | "armL"
  | "tail"
  | "wave",
  number
>;
/** What of the drawing the screen shows, in its own units (375 across on a phone). */
export type View = { x: number; y: number; w: number; h: number };

let pen: CanvasRenderingContext2D | null = null;
export function letterWidths(letters: string[]) {
  pen ??= document.createElement("canvas").getContext("2d");
  if (pen) pen.font = "700 44px Poppins";
  return letters.map((ch) => (pen?.measureText(ch).width ?? 24) - 1.7);
}

// ---------- three friends, in circles of radius 100 ----------
export const PEOPLE = (() => {
  const g = (id: string, a: string, b: string) =>
    `<linearGradient id="so-${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const defs =
    g("pA", "#ff9ecb", "#ff5f8f") +
    g("pB", "#8fe9ff", "#4c8dff") +
    g("pC", "#ffd978", "#ff9340") +
    g("hA", "#5a2b22", "#24100f") +
    g("hB", "#2f2a3d", "#12101c") +
    g("hC", "#3a2030", "#160c16") +
    g("sA", "#dc9566", "#bd7247") +
    g("sB", "#f0ba8a", "#d9945f") +
    g("sC", "#e6a97b", "#ca8253") +
    g("cA", "#fff3dc", "#ffd9a0") +
    g("cB", "#1e2a5a", "#131a3d") +
    g("cC", "#7a2ee6", "#4c14a8") +
    `<clipPath id="so-pop"><path d="M-100 0A100 100 0 0 0 100 0V-190H-100Z"/></clipPath><clipPath id="so-face"><path d="M-39 -32C-40 8 -30 38 -12 50Q0 57 12 50C30 38 40 8 39 -32C38 -76 -38 -76 -39 -32Z"/></clipPath><radialGradient id="so-glass" cx=".32" cy=".2" r=".95"><stop stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
  const head = (skin: string, dark: string, p: Look, o: Features) => {
    const eye = (k: number) => {
      const x = k * 17,
        y = -9;
      if (p.joy > 0.6)
        return `<path d="M${x - 9} ${y + 3}Q${x} ${y - 8} ${x + 9} ${y + 3}" fill="none" stroke="#1c0f12" stroke-width="4" stroke-linecap="round"/>${o.lash ? `<path d="M${x + k * 9} ${y + 3}l${k * 5} -3" stroke="#1c0f12" stroke-width="3" stroke-linecap="round"/>` : ""}`;
      return `<g transform="translate(${x} ${y}) scale(${k} ${Math.max(0.08, p.eye)})"><path d="M-10.5 2Q-3 -13 11 -3Q5 10.5 -10.5 2Z" fill="#fff"/><circle cx="${k * p.lx * 3.4}" cy="${-1 + p.ly * 2.6}" r="6" fill="#2a1512"/><circle cx="${k * p.lx * 3.4 - 1.6}" cy="${-2.8 + p.ly * 2.6}" r="2.1" fill="#fff"/></g><path d="M${x - k * 10} ${y + 2}Q${x - k * 2} ${y - 14 * Math.max(0.1, p.eye)} ${x + k * 11} ${y - 2}${o.lash ? `l${k * 5} -4` : ""}" fill="none" stroke="#1c0f12" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    const j = p.joy,
      mw = 13 + j * 4;
    return `<path d="M-19 26V66Q0 92 19 66V26Z" fill="${dark}"/><ellipse cx="-39" cy="-4" rx="7" ry="11" fill="${dark}"/><ellipse cx="39" cy="-4" rx="7" ry="11" fill="${dark}"/>
    <g clip-path="url(#so-face)"><rect x="-50" y="-90" width="100" height="160" fill="url(#so-${skin})"/><path d="M14 -80C2 -40 24 -20 16 6C10 28 14 44 -4 64H60V-80Z" fill="${dark}" opacity=".5"/><ellipse cx="-22" cy="13" rx="11" ry="7" fill="#ff5a5a" opacity=".32"/><ellipse cx="25" cy="13" rx="10" ry="7" fill="#ff5a5a" opacity=".32"/><path d="M-30 -52Q-18 -66 0 -66" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".22"/>${o.beard || ""}</g>
    ${eye(-1)}${eye(1)}<path d="M-28 ${-24 - j * 3}Q-18 ${-32 - j * 3} -8 ${-26 - j * 2}M8 ${-26 - j * 2}Q18 ${-32 - j * 3} 28 ${-24 - j * 3}" fill="none" stroke="${o.brow}" stroke-width="${o.bw || 4.6}" stroke-linecap="round"/>
    <path d="M1 -6C2 2 8 9 6 13Q2 17 -5 14" fill="none" stroke="${dark}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${-mw} 25Q0 ${29 - j * 2} ${mw} 25Q${mw * 0.6} ${32 + j * 13} 0 ${33 + j * 13}Q${-mw * 0.6} ${32 + j * 13} ${-mw} 25Z" fill="${o.lip}"/>${j > 0.15 ? `<path d="M${-mw + 3} 26.5Q0 ${30 - j * 2} ${mw - 3} 26.5Q${mw * 0.5} ${27 + j * 8} 0 ${28 + j * 8}Q${-mw * 0.5} ${27 + j * 8} ${-mw + 3} 26.5Z" fill="#fff"/>` : ""}`;
  };
  const body = (c: string, d: string) =>
    `<path d="M-104 120C-98 84 -60 74 -21 62Q0 88 21 62C60 74 98 84 104 120Z" fill="url(#so-${c})"/>${d}`;
  const curls = (list: [number, number, number][]) =>
    list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
  const art = [
    // Big curls and round gold glasses.
    (p: Look) =>
      `<g fill="url(#so-hA)">${curls([
        [-48, -40, 26],
        [-60, -8, 25],
        [-58, 26, 23],
        [-46, 52, 18],
        [48, -40, 26],
        [60, -8, 25],
        [58, 26, 23],
        [46, 52, 18],
        [-30, -74, 27],
        [0, -86, 28],
        [30, -74, 27],
      ])}</g>${body("cA", `<path d="M-26 64Q0 98 26 64" fill="none" stroke="#e0a65a" stroke-width="5"/>`)}${head("sA", "#9c5634", p, { brow: "#2a1210", lip: "#a3263a", lash: true })}<g fill="url(#so-hA)">${curls(
        [
          [-34, -52, 14],
          [-20, -64, 15],
          [-2, -68, 15],
          [16, -65, 15],
          [32, -54, 14],
        ],
      )}</g><g fill="none" stroke="#c97a5e" stroke-width="3" stroke-linecap="round" opacity=".6"><path d="M-46 -84Q-30 -98 -14 -100M-66 -30Q-72 -16 -70 -4M18 -102Q30 -96 38 -88"/></g><g fill="#fff" fill-opacity=".14" stroke="#ffc85a" stroke-width="3.4"><circle cx="-17.5" cy="-8" r="15.5"/><circle cx="17.5" cy="-8" r="15.5"/><path d="M-2 -10Q0 -13 2 -10M-33 -10L-41 -12M33 -10L41 -12" fill="none"/></g>`,
    // Swept-back hair and a short beard.
    (p: Look) =>
      `${body("cB", `<path d="M-24 62L-6 92L-30 100L-44 70ZM24 62L6 92L30 100L44 70Z" fill="#2f3f80"/><path d="M-20 64L0 92L20 64L0 80Z" fill="#fff"/>`)}${head("sB", "#a8653b", p, { brow: "#1b1622", bw: 6, lip: "#8c2f35", beard: `<path d="M-42 -6C-36 12 -30 16 -20 17Q0 12 20 17C30 16 36 12 42 -6V70H-42Z" fill="#1b1622" opacity=".88"/><path d="M-17 23Q0 17 17 23Q16 42 0 43Q-16 42 -17 23Z" fill="#c98354"/>` })}<path d="M-42 -14C-52 -58 -38 -92 6 -98C44 -100 58 -66 43 -14C40 -30 38 -40 30 -46C8 -40 -18 -44 -28 -52C-36 -42 -38 -32 -42 -14Z" fill="url(#so-hB)"/><path d="M-28 -60C-16 -80 10 -88 34 -78M-20 -54C-4 -66 16 -70 36 -62" fill="none" stroke="#7c76a6" stroke-width="3.4" stroke-linecap="round" opacity=".7"/>`,
    // Centre parting, a high bun and gold earrings.
    (p: Look) =>
      `<circle cx="0" cy="-94" r="25" fill="url(#so-hC)"/><path d="M-14 -104Q0 -114 14 -106" fill="none" stroke="#9a6a86" stroke-width="3.4" stroke-linecap="round" opacity=".8"/>${body("cC", `<path d="M-24 63Q0 100 24 63" fill="none" stroke="#ffd36b" stroke-width="7"/><path d="M-60 82l6 6-6 6-6-6ZM60 82l6 6-6 6-6-6Z" fill="#ffd36b"/>`)}${head("sC", "#96542f", p, { brow: "#1d1018", lip: "#c2243f", lash: true })}<path d="M0 -68C-20 -62 -36 -44 -41 -6C-52 -28 -50 -84 0 -86C50 -84 52 -28 41 -6C36 -44 20 -62 0 -68Z" fill="url(#so-hC)"/><path d="M-6 -78C-26 -74 -38 -60 -43 -42M8 -78C26 -74 37 -62 42 -46" fill="none" stroke="#9a6a86" stroke-width="3" stroke-linecap="round" opacity=".7"/>${[-1, 1].map((k) => `<g transform="translate(${k * 41} 10)"><circle r="3.6" fill="#ffd36b"/><path d="M-8 14Q0 -2 8 14Z" fill="#ffc23d"/><path d="M-8 14H8" stroke="#b86d10" stroke-width="2.4"/><circle cx="-5" cy="18" r="2" fill="#ffd36b"/><circle cy="19" r="2" fill="#ffd36b"/><circle cx="5" cy="18" r="2" fill="#ffd36b"/></g>`).join("")}`,
  ];
  return {
    defs,
    draw: (i: number, p: Look) =>
      `<ellipse cx="0" cy="22" rx="98" ry="96" fill="#4a2ba8" opacity=".22"/><circle r="106" fill="#fff"/><circle r="95" fill="url(#so-p${"ABC"[i]})"/><circle r="95" fill="url(#so-glass)"/><g clip-path="url(#so-pop)"><g transform="translate(0 13) scale(1.17)">${art[i]!(p)}</g></g><path d="M-100.5 0A100.5 100.5 0 0 0 100.5 0" fill="none" stroke="#fff" stroke-width="11"/>`,
  };
})();

// ---------- small tools ----------
export const S = 0.48,
  W = 540,
  N = 612,
  INK = "#12121a",
  EDGE = "#14351f",
  LIME = "#c6e55f";
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const E: Record<Ease, (p: number) => number> = {
  io: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  o: (p) => 1 - (1 - p) ** 3,
  i: (p) => p * p,
  l: (p) => p,
  back: (p) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2,
};
/** Value of a keyframe track at t: [[time, value, ease into it]...] */
export const K = (t: number, k: Key[]): number => {
  if (t <= k[0]![0]) return k[0]![1];
  for (let i = 1; i < k.length; i++)
    if (t < k[i]![0]) {
      const [a, v] = k[i - 1]!,
        [b, w, e] = k[i]!;
      return v + (w - v) * E[e || "io"]((t - a) / (b - a));
    }
  return k.at(-1)![1];
};
/** A wobble that starts at t0 and dies away. */
export const wob = (t: number, t0: number, f = 3, d = 4) =>
  t < t0 ? 0 : Math.exp(-d * (t - t0)) * Math.sin(2 * Math.PI * f * (t - t0));
export const win = (t: number, a: number, b: number, r = 0.25) =>
  clamp((t - a) / r) * clamp((b - t) / r);

// ---------- the seal, in the units of the original drawing (640 x 485) ----------
export const BODY =
  "M312 9C222 9 168 60 142 130C122 185 114 235 110 285C105 312 104 340 114 372C126 412 154 450 209 462C250 468 380 468 415 462C470 450 498 412 510 372C520 340 519 312 514 285C510 240 500 200 484 160C455 75 402 9 312 9Z";
// One tail with two points, below the body: under water except in the leap.
export const TAIL =
  "M262 440C262 486 226 512 176 508C196 542 262 552 312 518C362 552 428 542 448 508C398 512 362 486 362 440Z";
export const ARM =
  "M484 160C505 130 520 60 555 48C592 36 612 90 602 145C592 208 556 254 514 290L430 280L440 190Z";
/** The colours the seal and the coin are painted with; needed once wherever they are drawn. */
export const SEAL_DEFS = `<linearGradient id="so-gb" gradientUnits="userSpaceOnUse" x1="230" y1="9" x2="350" y2="466"><stop stop-color="#cdf49a"/><stop offset=".45" stop-color="#a5de80"/><stop offset="1" stop-color="#4fa964"/></linearGradient><linearGradient id="so-ga" gradientUnits="userSpaceOnUse" x1="560" y1="48" x2="500" y2="290"><stop stop-color="#d4f5a6"/><stop offset="1" stop-color="#97d477"/></linearGradient><linearGradient id="so-gt" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#a5de80"/><stop offset="1" stop-color="#48a05e"/></linearGradient><radialGradient id="so-gl"><stop stop-color="#f4ffdc"/><stop offset=".65" stop-color="#e2f8bb" stop-opacity=".8"/><stop offset="1" stop-color="#d2f2a2" stop-opacity="0"/></radialGradient><radialGradient id="so-gc" cx=".35" cy=".3" r=".9"><stop stop-color="#ffe88f"/><stop offset=".55" stop-color="#f6bd38"/><stop offset="1" stop-color="#d4861a"/></radialGradient><clipPath id="so-cb"><path d="${BODY}"/></clipPath><clipPath id="so-cc"><circle r="46"/></clipPath>`;
export const seal = (p: Pose) => {
  const armR = `rotate(${p.armR} 478 238)`,
    armL = `translate(624 0) scale(-1 1) rotate(${p.armL} 478 238)`;
  const tail = `rotate(${p.tail} 312 440)`;
  const parts: [string, string][] = [
    [TAIL, tail],
    [ARM, armL],
    [ARM, armR],
    [BODY, ""],
  ];
  const line = `fill="none" stroke="${EDGE}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"`;
  const fx = p.fx,
    fy = p.fy,
    near = 1.18,
    up = fy < 0 ? 1.62 : 1.18; // the nose is closest, so it travels furthest
  const eye = (x: number, y: number, r: number) =>
    p.happy > 0.5
      ? `<path d="M${x - 17} ${y + 7}Q${x} ${y - 17} ${x + 17} ${y + 7}" transform="rotate(${r} ${x} ${y})" ${line}/>`
      : `<g transform="translate(${x} ${y}) rotate(${r}) scale(1 ${Math.max(0.08, p.eye)})"><ellipse rx="13.5" ry="16.5" fill="${INK}"/><circle cx="${-4 + p.lookX * 4}" cy="${-6 + p.lookY * 3}" r="4.6" fill="#fff"/><circle cx="${4 + p.lookX * 3}" cy="6" r="2.2" fill="#fff" opacity=".8"/></g>`;
  const whisk = `stroke="#40100c" stroke-width="5.5" stroke-linecap="round" fill="none"`;
  const m = p.mouth;
  return `<g transform="translate(${p.x} ${p.y}) rotate(${p.lean}) skewX(${p.bend}) scale(${S}) translate(-312 -466)">
  ${parts.map(([d, tr]) => `<path d="${d}" transform="${tr}" fill="${EDGE}" stroke="${EDGE}" stroke-width="14" stroke-linejoin="round"/>`).join("")}
  ${parts.map(([d, tr], i) => `<path d="${d}" transform="${tr}" fill="url(#so-${i === 3 ? "gb" : i === 0 ? "gt" : "ga"})"/>`).join("")}
  <g clip-path="url(#so-cb)"><ellipse cx="${330 + fx * 0.3}" cy="${365 + fy * 0.15}" rx="128" ry="112" fill="url(#so-gl)"/><path d="${BODY}" transform="translate(-20 -16)" fill="none" stroke="#2c8a57" stroke-width="58" opacity=".22"/><path d="${BODY}" transform="translate(-9 -7)" fill="none" stroke="#2c8a57" stroke-width="26" opacity=".22"/><path d="${BODY}" transform="translate(9 9)" fill="none" stroke="#f6ffd9" stroke-width="22" opacity=".35"/><path d="M508 300C500 360 480 410 440 440" fill="none" stroke="#e9d9ff" stroke-width="7" stroke-linecap="round" opacity=".55"/>
  <path d="M312 22C232 22 180 68 154 134C136 186 138 232 130 270" fill="none" stroke="#f4ffd6" stroke-width="9" stroke-linecap="round" opacity=".75"/>
  <ellipse cx="205" cy="82" rx="26" ry="15" transform="rotate(-42 205 82)" fill="#fbffe8" opacity=".85"/><circle cx="172" cy="126" r="7" fill="#fbffe8" opacity=".8"/></g>
  <g clip-path="url(#so-cb)"><g transform="translate(${fx} ${fy})"><ellipse cx="205" cy="198" rx="29" ry="22" fill="#ff9d94" opacity=".6"/><ellipse cx="441" cy="150" rx="27" ry="21" fill="#ff9d94" opacity=".6"/></g></g>
  <g transform="translate(${fx} ${fy})">
    <path d="M200 188Q212 181 225 183M212 208Q220 206 227 199M421 139Q431 132 442 133M428 153Q437 153 445 156" ${whisk}/>
    ${eye(252, 146, -4)}${eye(381, 116, -10)}
    <g transform="translate(${fx * (near - 1)} ${fy * (up - 1)})">
      <g transform="translate(338 172) scale(1 ${m}) translate(-338 -172)"><path d="M311 186C312 214 326 229 342 229C360 228 366 206 361 172C345 176 330 172 311 186Z" fill="#6a1216" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/><path d="M322 208C330 196 346 194 356 208C352 220 346 224 340 224C331 224 325 216 322 208Z" fill="#f0716c"/></g>
      <path d="M292 179C299 189 318 187 334 171C349 177 371 178 374 163" ${line}/>
      <ellipse cx="331" cy="152" rx="31" ry="20.5" transform="rotate(-8 331 152)" fill="${INK}"/><path d="M315 148Q319 144 323 144" stroke="#fff" stroke-width="4.5" stroke-linecap="round" fill="none"/>
    </g></g></g>`;
};
/** Where a point of the seal's drawing lands on the screen. */
export const at = (p: Pose, x: number, y: number): [number, number] => {
  const Y = (y - 466) * S;
  const X = (x - 312) * S + Math.tan((p.bend * Math.PI) / 180) * Y;
  const a = (p.lean * Math.PI) / 180;
  return [p.x + X * Math.cos(a) - Y * Math.sin(a), p.y + X * Math.sin(a) + Y * Math.cos(a)];
};

export const coin = (x: number, y: number, r: number, spin: number, tilt = 0) => {
  // spin turns it edge-on and back
  const c = Math.cos(spin),
    w = Math.max(0.1, Math.abs(c)),
    side = 9 * Math.sin(spin) * Math.sign(c || 1);
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${r / 50})"><g transform="translate(${side} 0) scale(${w} 1)"><circle r="50" fill="#a9701a" stroke="${INK}" stroke-width="8"/></g><g transform="scale(${w} 1)"><circle r="50" fill="url(#so-gc)" stroke="${INK}" stroke-width="7"/><circle r="38" fill="none" stroke="#9c6413" stroke-width="3.5"/><path d="M-19 -21H20M-19 -7H20M-9 -21C15 -21 15 7 -9 7H-17L10 27" fill="none" stroke="#7a4a08" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M-30 -20A36 36 0 0 1 -12 -34" stroke="#fff6c9" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M${-70 + ((((spin * 20 + tilt * 4 + x + y) % 140) + 140) % 140)} -60l26 0l-44 120l-26 0Z" fill="#fff" opacity=".38" clip-path="url(#so-cc)"/></g></g>`;
};

// ---------- water ----------
export const HITS: [number, number, number, number][] = [
  [0.85, 187, 1, W],
  [3.36, 187, 1.7, W],
  [9.72, 187, 1.8, W],
  // Swimming across, then the leap.
  [10.05, 130, 0.35, W],
  [10.2, 84, 0.35, W],
  [10.34, 48, 0.4, W],
  [10.5, 30, 1.4, W],
  [11.2, 112, 1.8, W],
  [23.45, 187, 1.8, W], // the last dive
]; // time, x, size, level
export const surface = (x: number, t: number, u: number, lead: number, lv: number) => {
  const n = lv === N ? 0.8 : 1;
  // The water rushes past while the seal swims to the second scene.
  const rush = K(t, [
    [9.6, 0],
    [10.8, 9],
  ]);
  let y =
    5 * n * Math.sin(x / (46 + lead * 9) + u * 2.1 + lead + rush) +
    3 * n * Math.sin(x / 23 - u * 2.9 + lead * 2 + rush);
  for (const [t0, hx, k, l] of HITS) {
    const d = t - t0;
    if (l === lv && d > 0 && d < 2.5)
      y -=
        k *
        17 *
        Math.exp(-2.2 * d) *
        Math.cos(Math.abs(x - hx) / 17 - d * 13) *
        Math.exp(-Math.abs(x - hx) / (40 + d * 170));
  }
  return y;
};
export const pool = (
  t: number,
  u: number,
  v: View,
  lv: number,
  off: number,
  lead: number,
  up: number,
  fill: string,
  shine = "",
) => {
  let d = "";
  for (let x = v.x - 30; x <= v.x + v.w + 30; x += 7.5)
    d += `${d ? "L" : "M"}${x} ${(lv + off + up + surface(x, t, u, lead, lv)).toFixed(1)}`;
  return `<path d="${d}L${v.x + v.w + 60} 1700L${v.x - 60} 1700Z" fill="${fill}"/>${shine ? `<path d="${d}" fill="none" stroke="${shine}" stroke-width="3.5" stroke-linecap="round"/>` : ""}`;
};
export const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
export const drops = (t: number, lv: number) =>
  HITS.map(([t0, x, k, l], h) => {
    const d = t - t0;
    if (l !== lv || d < 0 || d > 1.3 || t > 23.95) return "";
    return Array.from({ length: Math.round(12 * k) }, (_, i) => {
      const vx = (rnd(i, h) - 0.5) * 300 * k ** 0.5,
        vy = -(240 + rnd(i, h + 9) * 330) * k ** 0.4,
        X = x + (rnd(i, h + 4) - 0.5) * 70 * k + (lv === N ? (i % 2 ? 34 : -34) : 0) + vx * d,
        Y = lv + vy * d + 620 * d * d;
      if (Y > lv + 14) return "";
      const q = 2 + rnd(i, h + 7) * 5.5,
        a = (Math.atan2(vy + 1240 * d, vx) * 180) / Math.PI;
      return `<g transform="translate(${X} ${Y}) rotate(${a})"><ellipse rx="${q * 1.4}" ry="${q}" fill="url(#so-dr)"/><ellipse cx="${-q * 0.3}" cy="${-q * 0.3}" rx="${q * 0.4}" ry="${q * 0.25}" fill="#fff" opacity=".9"/></g>`;
    }).join("");
  }).join("");
export const ring = (x: number, y: number, w: number, t: number, i: number) =>
  [0, 0.5]
    .map((o) => {
      const q = (t * 0.45 + o + i * 0.3) % 1;
      return `<ellipse cx="${x}" cy="${y}" rx="${w * (0.85 + q * 0.5)}" ry="${w * (0.13 + q * 0.07)}" fill="none" stroke="#f0ffc0" stroke-width="2.4" opacity="${0.7 * (1 - q)}"/>`;
    })
    .join("");
export const star = (x: number, y: number, r: number, a: number, c = "#fff") =>
  r <= 0
    ? ""
    : `<path transform="translate(${x} ${y}) rotate(${a}) scale(${r})" d="M0 -10Q1.8 -1.8 10 0Q1.8 1.8 0 10Q-1.8 1.8 -10 0Q-1.8 -1.8 0 -10Z" fill="${c}"/>`;

/** The paid screen, `t` seconds in: the seal comes up at the bottom and catches the coin. */
export function paidSeal(t: number): string[] {
  const bal = win(t, 0.95, 9, 0.3),
    sway = Math.sin(t * 5);
  const p: Pose = {
    wave: 0,
    x: 187,
    y:
      K(t, [
        [0, 520],
        [0.42, 262, "o"],
        [0.75, 292],
      ]) +
      12 * Math.max(0, wob(t, 0.95, 2.2, 6)) +
      2 * Math.sin(t * 3),
    lean: 4 * wob(t, 0.3, 1.8, 3) + bal * 5 * sway,
    bend: -bal * 4 * Math.sin(t * 5 - 0.55),
    fx: bal * 5 * sway,
    fy: K(t, [
      [0.1, 0],
      [0.4, -72, "o"],
    ]),
    lookX: 0,
    lookY: -1,
    eye: 1,
    happy: t > 1.35 ? 1 : 0,
    mouth: K(t, [
      [0.2, 1.05],
      [0.9, 1],
      [1, 0.35],
      [1.3, 0.35],
      [1.45, 0.9],
    ]),
    armR:
      K(t, [
        [0.2, -6],
        [0.8, 30],
      ]) +
      bal * 14 * Math.sin(t * 5 + 2.6),
    armL:
      K(t, [
        [0.2, -6],
        [0.8, 30],
      ]) +
      bal * 14 * Math.sin(t * 5 - 0.4),
    tail: 9 * Math.sin(t * 5),
  };
  const [nx, ny] = at(p, 331 + p.fx * 1.18, 135 + p.fy * 1.62),
    R = 30,
    q = clamp((t - 0.2) / 0.75);
  const c =
    t < 0.2
      ? ""
      : q < 1
        ? coin(
            187 + (nx - 187) * q,
            290 + (ny - R - 289) * q - 4 * 130 * q * (1 - q),
            R,
            q * Math.PI * 6,
          )
        : coin(nx, ny - R + 1, R, 0, p.lean * 1.5 + 10 * wob(t, 0.95, 3, 4));
  return [`<defs>${SEAL_DEFS}</defs>`, seal(p), c];
}
