import { supabase } from "./supabase";
import { saveBill, type Bill, type Dish } from "./splitclub";

/**
 * Saves a new bill and its line items to Supabase Postgres tables (`bills` and `bill_items`)
 * and caches locally in localStorage.
 */
export async function saveBillToSupabase(bill: Bill, hostUserId?: string): Promise<boolean> {
  // Always save locally first for instant availability
  saveBill(bill);

  try {
    // 1. Insert header into bills table
    const { error: billError } = await supabase.from("bills").upsert(
      {
        code: bill.code,
        restaurant: bill.restaurant,
        upi: bill.upi,
        host_name: bill.hostName || "Host",
        host_id: hostUserId || null,
        locked: bill.locked || false,
        created_at: new Date(bill.createdAt).toISOString(),
      },
      { onConflict: "code" },
    );

    if (billError) {
      console.warn("Supabase save bill error:", billError.message);
      return false;
    }

    // 2. Insert line items into bill_items table
    if (bill.items.length > 0) {
      const dbItems = bill.items.map((item) => ({
        id: item.id,
        bill_code: bill.code,
        name: item.name,
        price: item.price,
        portions: item.portions,
        whole_table: item.wholeTable || false,
      }));

      const { error: itemsError } = await supabase
        .from("bill_items")
        .upsert(dbItems, { onConflict: "id" });

      if (itemsError) {
        console.warn("Supabase save bill_items error:", itemsError.message);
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
      .ilike("code", cleanCode)
      .maybeSingle();

    if (billError || !billData) return null;

    const matchedCode = billData.code;

    // 2. Query bill items
    const { data: itemsData, error: itemsError } = await supabase
      .from("bill_items")
      .select("*")
      .ilike("bill_code", matchedCode);

    if (itemsError || !itemsData) return null;

    const itemIds = itemsData.map((i) => i.id);

    // 3. Query portion claims
    const claimsMap: Record<string, Record<number, string>> = {};
    if (itemIds.length > 0) {
      const { data: claimsData } = await supabase.from("claims").select("*").in("item_id", itemIds);

      if (claimsData) {
        claimsData.forEach((c) => {
          if (!claimsMap[c.item_id]) claimsMap[c.item_id] = {};
          claimsMap[c.item_id]![c.slot_index] = c.claimed_by_name;
        });
      }
    }

    // 4. Construct complete Bill object
    const items: Dish[] = itemsData.map((item) => {
      const portionCount = item.portions || 1;
      const claims: (string | null)[] = Array.from({ length: portionCount }, (_, idx) => {
        return claimsMap[item.id]?.[idx] || null;
      });

      return {
        id: item.id,
        name: item.name,
        price: Number(item.price),
        portions: portionCount,
        claims,
        wholeTable: Boolean(item.whole_table),
      };
    });

    const bill: Bill = {
      code: billData.code,
      restaurant: billData.restaurant,
      upi: billData.upi,
      hostName: billData.host_name || undefined,
      items,
      createdAt: new Date(billData.created_at).getTime(),
      locked: Boolean(billData.locked),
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
 * Syncs a portion slot claim or release to Supabase `claims` table.
 */
export async function syncClaimToSupabase(
  itemId: string,
  slotIndex: number,
  claimedByName: string | null,
  userId?: string,
): Promise<boolean> {
  try {
    if (claimedByName) {
      // Upsert claim
      const { error } = await supabase.from("claims").upsert(
        {
          item_id: itemId,
          slot_index: slotIndex,
          claimed_by_name: claimedByName,
          claimed_by_id: userId || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "item_id,slot_index" },
      );
      if (error) console.warn("Supabase upsert claim error:", error.message);
    } else {
      // Delete claim
      const { error } = await supabase
        .from("claims")
        .delete()
        .match({ item_id: itemId, slot_index: slotIndex });
      if (error) console.warn("Supabase delete claim error:", error.message);
    }
    return true;
  } catch (err) {
    console.warn("Failed to sync claim to Supabase:", err);
    return false;
  }
}

/**
 * Updates bill lock state in Supabase `bills` table.
 */
export async function updateBillLockInSupabase(code: string, locked: boolean): Promise<boolean> {
  try {
    const { error } = await supabase.from("bills").update({ locked }).eq("code", code);
    if (error) console.warn("Supabase update bill lock error:", error.message);
    return !error;
  } catch (err) {
    console.warn("Failed to update bill lock in Supabase:", err);
    return false;
  }
}
