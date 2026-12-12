// A friend’s circle when they have no picture. Lime and orange are left out: they mean money.
export const AVATAR_TINTS = ["#c6a6ff", "#8fa3ff", "#ff7ac8", "#5fe0cf", "#9bdcff", "#ffb3a7"];

/** Two letters and a colour from the whole name, so "Anu" and "Arjun" don’t look alike. */
export function initialsLook(name: string): { initials: string; tint: string } {
  // Only letters and numbers: a leading "@" or emoji is not an initial.
  const words = name.split(/\s+/).flatMap((w) => {
    const letters = w.match(/[\p{L}\p{N}]/gu);
    return letters ? [letters] : [];
  });
  const picked = words.length > 1 ? [words[0]![0], words[1]![0]] : (words[0]?.slice(0, 2) ?? ["?"]);
  let hash = 0;
  for (const ch of name.trim().toLowerCase()) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return {
    initials: picked.join("").toUpperCase(),
    tint: AVATAR_TINTS[hash % AVATAR_TINTS.length]!,
  };
}
