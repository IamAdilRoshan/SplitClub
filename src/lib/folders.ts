import { breakdown } from "./split";
import type { Bill } from "./types";

/** Bills sort into two folders: still in play, or done. */
export const FOLDERS = ["open", "settled"] as const;
export type Folder = (typeof FOLDERS)[number];

/**
 * Settled means closed *and* everyone has paid. A bill closed while someone still owes
 * stays in Open, so unpaid money never hides in the done pile.
 */
const isSettled = (bill: Bill) =>
  bill.status === "closed" && breakdown(bill).people.every((p) => p.paid);

export const inFolder = (bill: Bill, folder: Folder) =>
  folder === "settled" ? isSettled(bill) : !isSettled(bill);

export const folderTitle = (f: Folder) => (f === "open" ? "Open" : "Settled");
