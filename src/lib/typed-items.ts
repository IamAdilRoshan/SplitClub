/**
 * Bill lines from one line of text, typed or said into the keyboard's mic:
 * "salad 140, tea 60" or "Salad 140 tea 60" → Salad ₹140, Tea ₹60.
 *
 * In each piece the last number is the price and earlier ones stay in the name
 * ("Chicken 65 250" → Chicken 65, ₹250). Prices with no words ("120, 80") become lines
 * without a name, to be typed in. Words with no price are handed back in `rest`.
 * shortcut: digits only, as phone keyboards write them; number words ("one forty") aren't read.
 */
export function itemsFromText(text: string): {
  items: { name: string; price: number }[];
  rest: string;
} {
  const items: { name: string; price: number }[] = [];
  const rest: string[] = [];
  const cleaned = text
    // Rupee signs and words, and "/-" after a price.
    .replace(/₹|\b(rs|inr|rupees?)\b\.?|\/-/gi, " ")
    // "1,250" is one price; any other comma separates items.
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    // Dictation can write "one forty" as a time: "1:40".
    .replace(/\b(\d{1,2}):(\d{2})\b/g, "$1$2");
  for (const part of cleaned.split(/[,;\n+]/)) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const isNum = (t: string) => /^\d+(\.\d{1,2})?$/.test(t);
    // Only prices: one unnamed line each.
    if (tokens.every(isNum)) {
      for (const t of tokens) items.push({ name: "", price: Number(t) });
      continue;
    }
    // A piece ends at a number followed by a word: "salad 140 | tea 60".
    const chunks: string[][] = [[]];
    tokens.forEach((t, i) => {
      chunks.at(-1)!.push(t);
      if (isNum(t) && tokens[i + 1] && !isNum(tokens[i + 1]!)) chunks.push([]);
    });
    let carry: string[] = [];
    for (const chunk of chunks) {
      const words = [...carry, ...chunk];
      carry = [];
      if (!words.length) continue;
      // A number with no words yet ("7" in "7 up 40") belongs to the next name.
      if (!words.some((w) => /[a-z]/i.test(w))) {
        carry = words;
        continue;
      }
      const last = words.at(-1)!;
      if (!isNum(last)) {
        rest.push(words.join(" "));
        continue;
      }
      const name = words
        .slice(0, -1)
        .join(" ")
        // Spoken joins and fillers: "and tea 60", "salad for 140", "tea = 60".
        .replace(/^(and|&|then|plus|also)\s+/i, "")
        .replace(/\s+(for|at|is|was|costs?|of)$/i, "")
        .replace(/[\s:=-]+$/, "")
        .trim();
      items.push({ name: name.charAt(0).toUpperCase() + name.slice(1), price: Number(last) });
    }
    if (carry.length) rest.push(carry.join(" "));
  }
  return { items, rest: rest.join(", ") };
}
