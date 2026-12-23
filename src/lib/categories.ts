/**
 * Sort spending into a few categories from its name alone, so "DMart", "Reliance Smart"
 * and "groceries" all land in Groceries. Bill shares are always Food.
 * shortcut: plain keyword lists; misses unusual names (they fall into Other). Upgrade to a
 * model or a per-expense override when the native app records merchant names from UPI.
 */
import type { SpendLine } from "./insights";

// The ids are listed again in firestore.rules (validCategory): change both together.
export type CategoryId =
  "food" | "groceries" | "transport" | "fuel" | "fun" | "shopping" | "bills" | "other";

export type Category = { id: CategoryId; label: string; color: string };

// Light block colours: near-black text sits on every one of them. None is a money colour
// (lime, orange) or the warning pink, so a category never looks like a debt.
export const CATEGORIES: Record<CategoryId, Category> = {
  food: { id: "food", label: "Food", color: "#c6a6ff" },
  groceries: { id: "groceries", label: "Groceries", color: "#8fe6a4" },
  transport: { id: "transport", label: "Transport", color: "#93dcff" },
  fuel: { id: "fuel", label: "Fuel", color: "#dcb99c" },
  fun: { id: "fun", label: "Fun", color: "#8fa3ff" },
  shopping: { id: "shopping", label: "Shopping", color: "#5fe0cf" },
  bills: { id: "bills", label: "Bills & recharge", color: "#ffe066" },
  other: { id: "other", label: "Other", color: "#d9d7e0" },
};

// Checked in order; the first list with a match wins. Matched against word starts.
const KEYWORDS: [CategoryId, string[]][] = [
  [
    "fuel",
    [
      "petrol",
      "diesel",
      "fuel",
      "cng",
      "indian oil",
      "iocl",
      "bharat petroleum",
      "bpcl",
      "hpcl",
      "shell",
    ],
  ],
  [
    "groceries",
    [
      "grocer",
      "supermarket",
      "hypermarket",
      "super market",
      "mart",
      "dmart",
      "d mart",
      "big bazaar",
      "bigbasket",
      "big basket",
      "blinkit",
      "zepto",
      "instamart",
      "jiomart",
      "reliance fresh",
      "reliance smart",
      "more retail",
      "spencer",
      "nature's basket",
      "kirana",
      "vegetable",
      "veggies",
      "fruits",
      "milk",
      "provision",
    ],
  ],
  [
    "transport",
    [
      "auto",
      "uber",
      "ola",
      "rapido",
      "metro",
      "bus",
      "cab",
      "taxi",
      "train",
      "irctc",
      "parking",
      "toll",
      "fastag",
    ],
  ],
  [
    "food",
    [
      "lunch",
      "dinner",
      "breakfast",
      "snack",
      "chai",
      "tea",
      "coffee",
      "cafe",
      "restaurant",
      "hotel",
      "swiggy",
      "zomato",
      "biryani",
      "pizza",
      "burger",
      "juice",
      "bakery",
      "food",
    ],
  ],
  [
    "fun",
    [
      "movie",
      "pvr",
      "inox",
      "cinema",
      "bookmyshow",
      "netflix",
      "spotify",
      "prime",
      "hotstar",
      "game",
      "concert",
      "party",
    ],
  ],
  [
    "shopping",
    [
      "amazon",
      "flipkart",
      "myntra",
      "ajio",
      "meesho",
      "nykaa",
      "clothes",
      "shoes",
      "shopping",
      "mall",
      "decathlon",
    ],
  ],
  [
    "bills",
    [
      "recharge",
      "electricity",
      "bescom",
      "kseb",
      "water bill",
      "wifi",
      "broadband",
      "jio",
      "airtel",
      "vi ",
      "rent",
      "emi",
      "insurance",
      "gas",
    ],
  ],
];

/**
 * A spend line’s category: bill shares are always Food; an expense goes by the one picked by
 * hand, else by its note.
 */
export function categoryOf(l: SpendLine): CategoryId {
  if (l.kind === "bill") return "food";
  // Read from the phone’s data, so only a real category id counts.
  if (l.category && Object.prototype.hasOwnProperty.call(CATEGORIES, l.category)) return l.category;
  return categorize(l.title);
}

export function categorize(name: string): CategoryId {
  // Statements print either apostrophe.
  const s = ` ${name
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")} `;
  for (const [id, words] of KEYWORDS) {
    if (words.some((w) => s.includes(` ${w}`))) return id;
  }
  return "other";
}
