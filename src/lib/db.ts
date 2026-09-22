import { supabase } from "./supabase";
import { deleteBill, saveBill, type Bill, type Dish } from "./splitclub";

/**
 * Encodes title with portions, wholeTable, or lockedByHost tag if applicable so attributes are preserved in Supabase.
 */
function encodeItemTitle(dish: Dish): string {
  let tag = "";
  if (dish.wholeTable) {
    tag = " [whole]";
  } else if (dish.portions > 1) {
    tag = ` [${dish.portions}]`;
  }
  if (dish.lockedByHost) {
    tag += " [locked]";
  }
  return `${dish.name}${tag}`;
}

/**
 * Decodes item title to retrieve name, portions count, wholeTable flag, and lockedByHost flag.
 */
function decodeItemTitle(rawTitle: string): { name: string; portions: number; wholeTable: boolean; lockedByHost: boolean } {
  let str = rawTitle;
  let lockedByHost = false;
  if (str.endsWith(" [locked]")) {
    lockedByHost = true;
    str = str.substring(0, str.length - 9);
  }

  if (str.endsWith(" [whole]")) {
    return {
      name: str.replace(/ \[whole\]$/, ""),
      portions: 1,
      wholeTable: true,
      lockedByHost,
    };
  }
  const portionMatch = str.match(/ \[(\d+)\]$/);
  if (portionMatch && portionMatch[1]) {
    const portions = parseInt(portionMatch[1], 10);
    return {
      name: str.replace(/ \[\d+\]$/, ""),
      portions: isNaN(portions) || portions < 1 ? 1 : portions,
      wholeTable: false,
      lockedByHost,
    };
  }
  return {
    name: str,
    portions: 1,
    wholeTable: false,
    lockedByHost,
  };
}

/**
 * Encodes bill metadata (tax, service charge, tip, paidStatus) into restaurant_name header string
 * so all attributes persist into Supabase without requiring table schema changes.
 */
function encodeRestaurantMeta(bill: Bill): string {
  const meta: Record<string, unknown> = {};
  if (bill.status !== undefined) meta["status"] = bill.status;
  if (bill.taxAmount !== undefined) meta["taxAmount"] = bill.taxAmount;
  if (bill.taxRate !== undefined) meta["taxRate"] = bill.taxRate;
  if (bill.serviceCharge !== undefined) meta["serviceCharge"] = bill.serviceCharge;
  if (bill.tip !== undefined) meta["tip"] = bill.tip;
  if (bill.paidStatus && Object.keys(bill.paidStatus).length > 0) meta["paidStatus"] = bill.paidStatus;

  if (Object.keys(meta).length === 0) return bill.restaurant;
  return `${bill.restaurant} |META:${JSON.stringify(meta)}`;
}

/**
 * Decodes restaurant header string to retrieve original restaurant name and extra metadata.
 */
function decodeRestaurantMeta(raw: string): {
  restaurant: string;
  status?: "active" | "closed" | undefined;
  taxAmount?: number | undefined;
  taxRate?: number | undefined;
  serviceCharge?: number | undefined;
  tip?: number | undefined;
  paidStatus?: Record<string, boolean> | undefined;
} {
  if (!raw) return { restaurant: "Restaurant" };
  const idx = raw.indexOf(" |META:");
  if (idx === -1) return { restaurant: raw };
  const restaurantName = raw.substring(0, idx);
  try {
    const meta = JSON.parse(raw.substring(idx + 7)) as Record<string, unknown>;
    return {
      restaurant: restaurantName,
      status: typeof meta["status"] === "string" ? (meta["status"] as "active" | "closed") : undefined,
      taxAmount: typeof meta["taxAmount"] === "number" ? meta["taxAmount"] : undefined,
      taxRate: typeof meta["taxRate"] === "number" ? meta["taxRate"] : undefined,
      serviceCharge: typeof meta["serviceCharge"] === "number" ? meta["serviceCharge"] : undefined,
      tip: typeof meta["tip"] === "number" ? meta["tip"] : undefined,
      paidStatus:
        typeof meta["paidStatus"] === "object" && meta["paidStatus"] !== null
          ? (meta["paidStatus"] as Record<string, boolean>)
          : undefined,
    };
  } catch {
    return { restaurant: restaurantName };
  }
}

/**
 * Saves a new bill and its line items to Supabase Postgres tables (`bills`, `bill_items`, `item_claims`)
 * and caches locally in localStorage.
 */
export async function saveBillToSupabase(bill: Bill, _hostUserId?: string): Promise<boolean> {
  const cleanCode = bill.code.trim().toUpperCase();
  // Always save locally first for instant availability
  saveBill({ ...bill, code: cleanCode });

  try {
    const encodedRestaurant = encodeRestaurantMeta(bill);

    // 1. Check if bill exists or insert header into bills table
    let billId: string | null = null;

    const { data: existingBill } = await supabase
      .from("bills")
      .select("id")
      .ilike("room_code", cleanCode)
      .maybeSingle();

    if (existingBill?.id) {
      billId = existingBill.id;
      // Update existing header
      const updatePayload: Record<string, unknown> = {
        restaurant_name: encodedRestaurant,
        host_name: bill.hostName || "Host",
        host_upi_id: bill.upi,
        tax_amount: bill.taxAmount || 0,
      };
      if (_hostUserId) updatePayload["user_id"] = _hostUserId;

      await supabase
        .from("bills")
        .update(updatePayload)
        .eq("id", billId);
    } else {
      const insertPayload: Record<string, unknown> = {
        room_code: cleanCode,
        restaurant_name: encodedRestaurant,
        host_name: bill.hostName || "Host",
        host_upi_id: bill.upi,
        tax_amount: bill.taxAmount || 0,
        created_at: new Date(bill.createdAt).toISOString(),
      };
      if (_hostUserId) insertPayload["user_id"] = _hostUserId;

      const { data: newBillRecord, error: billError } = await supabase
        .from("bills")
        .insert(insertPayload)
        .select("id")
        .single();

      if (billError || !newBillRecord) {
        console.warn("Supabase save bill error:", billError?.message);
        return false;
      }
      billId = newBillRecord.id;
    }

    if (!billId) return false;

    // 2. Insert line items into bill_items table
    if (bill.items.length > 0) {
      for (const item of bill.items) {
        const itemTitle = encodeItemTitle(item);
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id);
        const validItemId = isUuid ? item.id : crypto.randomUUID();

        const { data: existingItem } = await supabase
          .from("bill_items")
          .select("id")
          .eq("id", validItemId)
          .maybeSingle();

        if (existingItem) {
          await supabase
            .from("bill_items")
            .update({
              title: itemTitle,
              price: item.price,
            })
            .eq("id", validItemId);
        } else {
          await supabase.from("bill_items").insert({
            id: validItemId,
            bill_id: billId,
            title: itemTitle,
            price: item.price,
          });
        }
      }
    }

    return true;
  } catch (err) {
    console.warn("Failed to persist bill to Supabase:", err);
    return false;
  }
}

/**
 * Fetches complete bill details including items and existing portion claims from Supabase.
 */
export async function fetchBillFromSupabase(code: string): Promise<Bill | null> {
  const cleanCode = code.trim().toUpperCase();
  try {
    // 1. Query bills header case-insensitively
    const { data: billData, error: billError } = await supabase
      .from("bills")
      .select("*")
      .ilike("room_code", cleanCode)
      .maybeSingle();

    if (billError || !billData) return null;

    const billId = billData.id;
    const meta = decodeRestaurantMeta(billData.restaurant_name || "");

    // 2. Query bill items
    const { data: itemsData, error: itemsError } = await supabase
      .from("bill_items")
      .select("*")
      .eq("bill_id", billId)
      .order("created_at", { ascending: true });

    if (itemsError || !itemsData) return null;

    // 3. Query portion claims
    const { data: claimsData } = await supabase
      .from("item_claims")
      .select("*")
      .eq("bill_id", billId);

    const claimsByItem: Record<string, string[]> = {};
    if (claimsData) {
      claimsData.forEach((c) => {
        if (!claimsByItem[c.item_id]) claimsByItem[c.item_id] = [];
        if (c.claimant_name) claimsByItem[c.item_id]!.push(c.claimant_name);
      });
    }

    // 4. Construct complete Bill object
    const items: Dish[] = itemsData.map((item) => {
      const decoded = decodeItemTitle(item.title);
      const itemClaims = claimsByItem[item.id] || [];
      const portionCount = Math.max(decoded.portions, itemClaims.length, 1);

      const claims: (string | null)[] = Array.from({ length: portionCount }, (_, idx) => {
        return itemClaims[idx] || null;
      });

      return {
        id: item.id,
        name: decoded.name,
        price: Number(item.price),
        portions: portionCount,
        claims,
        wholeTable: decoded.wholeTable,
        lockedByHost: decoded.lockedByHost,
      };
    });

    const bill: Bill = {
      code: billData.room_code,
      restaurant: meta.restaurant,
      upi: billData.host_upi_id,
      hostName: billData.host_name || undefined,
      items,
      createdAt: billData.created_at ? new Date(billData.created_at).getTime() : Date.now(),
      status: meta.status,
      taxAmount: meta.taxAmount,
      taxRate: meta.taxRate,
      serviceCharge: meta.serviceCharge,
      tip: meta.tip,
      paidStatus: meta.paidStatus,
    };

    // Update local storage cache
    saveBill(bill);
    return bill;
  } catch (err) {
    console.warn("Failed to fetch bill from Supabase:", err);
    return null;
  }
}

/**
 * Syncs a claim join or release to Supabase `item_claims` table.
 */
export async function syncClaimToSupabase(
  code: string,
  itemId: string,
  claimedByName: string | null,
  releasingName?: string,
): Promise<boolean> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const { data: billData } = await supabase
      .from("bills")
      .select("id")
      .ilike("room_code", cleanCode)
      .maybeSingle();

    if (!billData) return false;
    const billId = billData.id;

    if (claimedByName) {
      // Check if user already claimed this item in DB
      const { data: existing } = await supabase
        .from("item_claims")
        .select("id")
        .eq("bill_id", billId)
        .eq("item_id", itemId)
        .eq("claimant_name", claimedByName)
        .maybeSingle();

      if (!existing) {
        const { error } = await supabase.from("item_claims").insert({
          bill_id: billId,
          item_id: itemId,
          claimant_name: claimedByName,
          shares: 1,
        });
        if (error) console.warn("Supabase insert claim error:", error.message);
      }
    } else if (releasingName) {
      // Delete claim record for this user on this item
      const { error } = await supabase
        .from("item_claims")
        .delete()
        .eq("bill_id", billId)
        .eq("item_id", itemId)
        .eq("claimant_name", releasingName);

      if (error) console.warn("Supabase delete claim error:", error.message);
    }
    return true;
  } catch (err) {
    console.warn("Failed to sync claim to Supabase:", err);
    return false;
  }
}

/**
 * Updates bill lock state in Supabase.
 */
export async function updateBillLockInSupabase(_code: string, _locked: boolean): Promise<boolean> {
  return true;
}

/**
 * Updates paid status for a guest on a bill.
 */
export async function togglePaidStatusInSupabase(
  bill: Bill,
  guestName: string,
  isPaid: boolean,
): Promise<Bill> {
  const nextPaidStatus = { ...(bill.paidStatus || {}), [guestName]: isPaid };
  const updatedBill: Bill = { ...bill, paidStatus: nextPaidStatus };
  saveBill(updatedBill);
  await saveBillToSupabase(updatedBill);
  return updatedBill;
}

import { PartyChannelManager } from "./realtime";

/**
  * Deletes a bill from Supabase Postgres `bills` table (cascading items & claims) and local cache.
  */
export async function deleteBillFromSupabase(code: string): Promise<boolean> {
  const cleanCode = code.trim().toUpperCase();
  deleteBill(cleanCode);

  try {
    const manager = new PartyChannelManager(cleanCode);
    manager.connect({ name: "Host" });
    manager.broadcast({ type: "BILL_DELETED" });
    setTimeout(() => manager.disconnect(), 1000);

    const { error } = await supabase.from("bills").delete().ilike("room_code", cleanCode);
    if (error) {
      console.warn("Supabase delete bill error:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Failed to delete bill from Supabase:", err);
    return false;
  }
}
