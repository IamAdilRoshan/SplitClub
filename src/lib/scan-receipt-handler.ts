const MODEL = "gemini-2.5-flash";

const SYSTEM_PROMPT = `You are a receipt parsing engine. Analyze this image and extract the bill line items and tax breakdown into raw JSON with NO markdown formatting:
{
  "restaurant_name": "string or null",
  "items": [
    { "name": "Item name", "price": 0.00 }
  ],
  "subtotal": 0.00,
  "cgst": 0.00,
  "sgst": 0.00,
  "gst_total": 0.00,
  "service_charge": 0.00,
  "discount": 0.00,
  "grand_total": 0.00
}
Rules:
- Extract the store or restaurant brand name from the top header into "restaurant_name" (fallback to "Restaurant Bill" if unreadable).
- Only include actual dishes, drinks, or retail items.
- Look for CGST, SGST, GST, VAT, Service Charge, and Discounts.
- If no tax or GST line item exists on the receipt, return 0.00 for cgst, sgst, and gst_total.
- Ignore addresses, phone numbers, invoice IDs, dates, and payment metadata.`;

type GeminiReceipt = {
  restaurant_name: string | null;
  items: { name: string; price: number }[];
  gst_percent: number | null;
  grand_total: number | null;
};

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

/** Reject cross-site POSTs so the server-held key can't be driven from another origin. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-CORS clients (e.g. same-origin fetch without Origin) are fine
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** Extract the first JSON object from a possibly noisy model response. */
function extractJson(text: string): GeminiReceipt {
  let cleaned = text.trim();
  cleaned = cleaned
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("Couldn't read the receipt. Try a clearer photo.");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as GeminiReceipt;
}

async function callGemini(
  apiKey: string,
  base64: string,
  mimeType: string,
): Promise<GeminiReceipt> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(
    apiKey,
  )}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: SYSTEM_PROMPT }, { inline_data: { mime_type: mimeType, data: base64 } }],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson?.error?.message ?? "";
    } catch {
      /* ignore */
    }
    throw new Error(detail || `Gemini request failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new Error("Gemini returned no text. Try another photo.");
  return extractJson(text);
}

/**
 * Serverless handler for `POST /api/scan-receipt`.
 * Accepts `{ imageBase64: string, mimeType: string }`, calls Gemini 2.5 Flash
 * with the server-held key, and returns the structured receipt JSON.
 */
export async function handleScanReceipt(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }
  if (!isSameOrigin(request)) {
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  }

  const procEnv = (typeof process !== "undefined" ? process.env : {}) as Record<
    string,
    string | undefined
  >;
  const apiKey = procEnv["GEMINI_API_KEY"]?.trim();
  if (!apiKey) {
    return json({ error: "Receipt scanning is not configured on the server." }, 500);
  }

  let body: { imageBase64?: unknown; mimeType?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
  const mimeType =
    typeof body.mimeType === "string" && body.mimeType ? body.mimeType : "image/jpeg";
  if (!imageBase64) {
    return json({ error: "Missing image data." }, 400);
  }

  try {
    const receipt = await callGemini(apiKey, imageBase64, mimeType);
    return json(receipt, 200);
  } catch (err) {
    console.error("[scan-receipt]", err);
    return json({ error: err instanceof Error ? err.message : "Failed to scan the receipt." }, 502);
  }
}
