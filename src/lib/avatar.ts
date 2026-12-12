/**
 * Cartoon avatars (Avataaars by Pablo Stanley, drawn on the phone by DiceBear). A look is
 * kept as a short "key=value&..." code: on a friend as the code itself, and on my profile
 * inside the picture, so the maker can reopen with the same choices.
 */
import { createAvatar } from "@dicebear/core";
import * as avataaars from "@dicebear/avataaars";

export type Part =
  | "skinColor"
  | "top"
  | "hairColor"
  | "eyes"
  | "eyebrows"
  | "mouth"
  | "facialHair"
  | "accessories"
  | "clothing"
  | "clothesColor"
  | "backgroundColor";
export type Look = Record<Part, string>;

const HAIR = ["2c1b18", "4a312c", "724133", "a55728", "b58143", "d6b370", "c93305", "e8e1e1"];

/** What the maker offers, in tab order. "" means none. Odd faces and costumes are left out. */
export const PARTS: { part: Part; label: string; values: string[] }[] = [
  {
    part: "skinColor",
    label: "Skin",
    values: ["ffdbb4", "edb98a", "d08b5b", "ae5d29", "614335", "f8d25c"],
  },
  {
    part: "backgroundColor",
    label: "Background",
    values: [
      "c6a6ff",
      "d3f564",
      "ffbd59",
      "8fa3ff",
      "ff7ac8",
      "5fe0cf",
      "ffe066",
      "ff8a65",
      "15131c",
      "ffffff",
    ],
  },
  {
    part: "top",
    label: "Hair",
    values: [
      "shortFlat",
      "shortRound",
      "shortCurly",
      "shortWaved",
      "theCaesar",
      "theCaesarAndSidePart",
      "sides",
      "shavedSides",
      "shaggy",
      "shaggyMullet",
      "frizzle",
      "dreads01",
      "dreads02",
      "dreads",
      "fro",
      "froBand",
      "bun",
      "bob",
      "curly",
      "curvy",
      "longButNotTooLong",
      "straight01",
      "straight02",
      "straightAndStrand",
      "bigHair",
      "miaWallace",
      "frida",
      "hijab",
      "turban",
      "hat",
      "",
    ],
  },
  { part: "hairColor", label: "Hair colour", values: HAIR },
  {
    part: "facialHair",
    label: "Beard",
    values: ["", "beardLight", "beardMedium", "beardMajestic", "moustacheFancy", "moustacheMagnum"],
  },
  {
    part: "accessories",
    label: "Glasses",
    values: ["", "prescription01", "prescription02", "round", "wayfarers", "sunglasses", "kurt"],
  },
  {
    part: "eyes",
    label: "Eyes",
    values: ["default", "happy", "wink", "squint", "side", "closed", "surprised", "hearts"],
  },
  {
    part: "eyebrows",
    label: "Brows",
    values: ["defaultNatural", "raisedExcitedNatural", "flatNatural", "upDownNatural"],
  },
  {
    part: "mouth",
    label: "Mouth",
    values: ["smile", "default", "twinkle", "serious", "tongue", "grimace"],
  },
  {
    part: "clothing",
    label: "Clothes",
    values: [
      "hoodie",
      "shirtCrewNeck",
      "shirtVNeck",
      "shirtScoopNeck",
      "collarAndSweater",
      "blazerAndShirt",
      "blazerAndSweater",
      "overall",
      "graphicShirt",
    ],
  },
  {
    part: "clothesColor",
    label: "Clothes colour",
    values: [
      "262e33",
      "ffffff",
      "5199e4",
      "25557c",
      "65c9ff",
      "a7ffc4",
      "ff488e",
      "ff5c5c",
      "ffffb1",
      "929598",
    ],
  },
];

export const DEFAULT_LOOK: Look = {
  skinColor: "d08b5b",
  top: "shortFlat",
  hairColor: "2c1b18",
  eyes: "default",
  eyebrows: "defaultNatural",
  mouth: "smile",
  facialHair: "",
  accessories: "",
  clothing: "hoodie",
  clothesColor: "262e33",
  backgroundColor: "c6a6ff",
};

export const lookCode = (look: Look) =>
  new URLSearchParams(PARTS.map(({ part }) => [part, look[part]])).toString();

/** A code back to a look. Anything unknown falls back to the default for that part. */
export function readLook(code: string): Look {
  const q = new URLSearchParams(code);
  const look = { ...DEFAULT_LOOK };
  for (const { part, values } of PARTS) {
    const v = q.get(part);
    // The background may be any colour I mix; every other part is one of the listed choices.
    const mixed = part === "backgroundColor" && /^[0-9a-f]{6}$/.test(v ?? "");
    if (v !== null && (values.includes(v) || mixed)) look[part] = v;
  }
  return look;
}

export function randomLook(random = Math.random): Look {
  const look = { ...DEFAULT_LOOK };
  for (const { part, values } of PARTS) look[part] = values[Math.floor(random() * values.length)]!;
  // Faces stay friendly when shuffled.
  look.eyes = random() < 0.8 ? "default" : "happy";
  look.mouth = random() < 0.8 ? "smile" : "twinkle";
  return look;
}

const cache = new Map<string, string>();

/** The picture for a code, as a data URL that carries the code with it. */
export function avatarSrc(raw: string): string {
  // A code can come from someone else’s document, so only its cleaned form goes in the picture.
  const l = readLook(raw);
  const code = lookCode(l);
  let src = cache.get(code);
  if (src) return src;
  const svg = createAvatar(avataaars, {
    ...(l.top && { top: [l.top as "bob"] }),
    topProbability: l.top ? 100 : 0,
    ...(l.facialHair && { facialHair: [l.facialHair as "beardLight"] }),
    facialHairProbability: l.facialHair ? 100 : 0,
    facialHairColor: [l.hairColor],
    ...(l.accessories && { accessories: [l.accessories as "round"] }),
    accessoriesProbability: l.accessories ? 100 : 0,
    accessoriesColor: ["262e33"],
    hairColor: [l.hairColor],
    hatColor: [l.clothesColor],
    skinColor: [l.skinColor],
    eyes: [l.eyes as "default"],
    eyebrows: [l.eyebrows as "default"],
    mouth: [l.mouth as "smile"],
    clothing: [l.clothing as "hoodie"],
    clothesColor: [l.clothesColor],
    clothingGraphic: ["pizza"],
    backgroundColor: [l.backgroundColor],
  }).toString();
  src = `data:image/svg+xml;utf8,${encodeURIComponent(`${svg}<!--look:${code.replace(/&/g, ";")}-->`)}`;
  cache.set(code, src);
  return src;
}

/** The code inside a saved profile picture; undefined for photos. */
export function codeOf(picture: string | undefined): string | undefined {
  if (!picture?.startsWith("data:image/svg+xml;utf8,")) return undefined;
  return /<!--look:([^>]*?)-->/
    .exec(decodeURIComponent(picture.slice(24)))?.[1]
    ?.replace(/;/g, "&");
}
