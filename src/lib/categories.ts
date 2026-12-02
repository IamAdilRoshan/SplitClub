/**
 * Sort spending into a few categories from its name alone, so "DMart", "Reliance Smart"
 * and "groceries" all land in Groceries. Bill shares are always Eating out.
 * shortcut: keyword lists, not AI; misses unusual names (they fall into Other). Upgrade to a
 * model or a per-expense override when the native app records merchant names from UPI.
 */
export type CategoryId =
  "food" | "groceries" | "transport" | "fuel" | "fun" | "shopping" | "bills" | "other";

export type Category = { id: CategoryId; label: string; color: string };

// Muted hues that read on both the dark and the light page.
export const CATEGORIES: Record<CategoryId, Category> = {
  food: { id: "food", label: "Eating out", color: "#8fbfa8" },
  groceries: { id: "groceries", label: "Groceries", color: "#7fa7c9" },
  transport: { id: "transport", label: "Transport", color: "#d9a86c" },
  fuel: { id: "fuel", label: "Fuel", color: "#c98a8a" },
  fun: { id: "fun", label: "Fun", color: "#a99bd0" },
  shopping: { id: "shopping", label: "Shopping", color: "#6fb3b3" },
  bills: { id: "bills", label: "Bills & recharge", color: "#b8a77a" },
  other: { id: "other", label: "Other", color: "#8a9893" },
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

export function categorize(name: string): CategoryId {
  const s = ` ${name.toLowerCase().replace(/[^a-z0-9' ]+/g, " ")} `;
  for (const [id, words] of KEYWORDS) {
    if (words.some((w) => s.includes(` ${w}`))) return id;
  }
  return "other";
}
