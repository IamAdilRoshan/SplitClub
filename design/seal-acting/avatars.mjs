// Three sample friends in the app's own avatar style. Run: node avatars.mjs
import { createAvatar } from "@dicebear/core";
import * as avataaars from "@dicebear/avataaars";
import { writeFileSync } from "node:fs";
const o = { mouth: ["smile"], eyes: ["happy"], eyebrows: ["defaultNatural"], accessoriesProbability: 0, facialHairProbability: 0 };
const make = (seed, top, c) => createAvatar(avataaars, { ...o, seed, top: [top], topProbability: 100, clothesColor: [c], skinColor: ["d08b5b"], hairColor: ["2c1b18"] }).toDataUri();
writeFileSync(new URL("avatars.js", import.meta.url), `window.AVATARS=${JSON.stringify([make("a", "shortFlat", "ff8fd0"), make("b", "straight01", "5fe0cf"), make("c", "shortCurly", "ffe066")])}`);
