import type { Item } from "./types";

const same = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * What a photo read, added to what was typed by hand. A line already typed (same name, same
 * price) is on that photo too, so it is not added twice; the typed one stays, with its split.
 */
export function mergeScan(typed: Item[], scanned: Item[]): Item[] {
  const left = [...typed];
  const fresh = scanned.filter((line) => {
    const at = left.findIndex((i) => i.price === line.price && same(i.name) === same(line.name));
    if (at < 0 || !line.name) return true;
    left.splice(at, 1); // two teas on the bill and one typed: the second is still added
    return false;
  });
  return [...typed, ...fresh];
}
