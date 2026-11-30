import "dotenv/config";
import express from "express";
import path from "path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

function hasValidGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(
    key &&
      key !== "MY_GEMINI_API_KEY" &&
      key !== "your_gemini_api_key_here" &&
      key.length > 10
  );
}

function createGeminiClient(): GoogleGenAI | null {
  if (!hasValidGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const ai = createGeminiClient();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Health endpoint indicating whether optional GEMINI_API_KEY is configured
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      geminiAvailable: Boolean(ai),
    });
  });

  // Single fast call to Gemini Flash-Lite (temperature 0, minimal thinking) returning
  // {intent, customer, items[], amount, confidence, language, reply_text, needs_confirmation, ...}
  // Receives: customer balances + aliases, last 20 transactions across all chats, and last 10 chat turns.
  app.post("/api/parse", async (req, res) => {
    if (!ai) {
      return res.status(200).json({ offline: true });
    }

    const {
      transcript,
      language,
      shopkeeperName,
      customers,
      lastTransactions,
      recentTurns,
      pendingState,
      quickMode,
    } = req.body ?? {};

    if (typeof transcript !== "string" || !transcript.trim()) {
      return res.status(400).json({ error: "Missing transcript" });
    }
    const cleanTranscript = transcript.trim().slice(0, 1000);

    const customerList = Array.isArray(customers)
      ? customers
          .slice(0, 80)
          .map(
            (c: { id: string; name: string; aliases?: string[]; balance: number }) =>
              `${c.id}: ${c.name}${
                c.aliases?.length ? ` [aliases: ${c.aliases.join(", ")}]` : ""
              } (baaki ₹${c.balance})`
          )
          .join("; ")
      : "";

    const txMemoryText = Array.isArray(lastTransactions)
      ? lastTransactions
          .slice(0, 20)
          .map(
            (t: {
              day: string;
              time: string;
              customerName: string;
              type: string;
              amount: number;
              items: string;
            }) =>
              `[${t.day} ${t.time}] ${t.customerName}: ${t.type === "payment" ? "JAMA (paid)" : "UDHAAR"} ₹${t.amount} (${t.items})`
          )
          .join("\n")
      : "";

    const historyText = Array.isArray(recentTurns)
      ? recentTurns
          .slice(-10)
          .map((t: { sender: string; text: string }) => `${t.sender}: ${t.text}`)
          .join("\n")
      : "";

    const systemInstruction = `You are BhaiBol, a warm, fast, respectful Indian kirana shop munshi assistant.
Return ONE compact JSON object in a single call. NEVER ask "Dobara boliye" if words were heard — ask one specific short question using what was heard.

RULES FOR reply_text:
- Write reply_text directly in the user's chosen language (${language || "hi"}).
- Warm, respectful ("aap", "${shopkeeperName ? `${shopkeeperName} ji` : "ji"}"), concise (under 18 words for memory answers, under 12 words for entries).
- If amount > 2000, include the amount in full Indian words in reply_text.
- If Quick Mode is ${quickMode ? "ON (<=500 saves immediately)" : "OFF (all amounts need confirmation)"}:
  - For add_udhaar/record_payment with amount <= 500 when Quick Mode is ON and customer is clearly resolved: set needs_confirmation=false and write short reply like "Likh liya. Galat ho toh 'undo' boliye."
  - For amount > 500 (or Quick Mode OFF) when customer is resolved: set needs_confirmation=true and ask short confirmation e.g. "Ramesh Sharma, 650 udhaar, ab 850. Sahi hai?"
- If user says BOTH their own name AND a ledger action (e.g. "Hey, mera naam Kanishk hai, Sharma ji ke 450 udhaar jama kar do"):
  - Put "Kanishk" in shopkeeper_name AND pick the ledger intent (record_payment or add_udhaar)!
- Understand "udhaar jama kar do" / "jama kar do" / "diye" as record_payment, and "udhaar likh do" / "ka udhaar" as add_udhaar.
- Convert Indian spoken numbers: dhai sau=250, dedh sau=150, pachas=50, sawa sau=125, hazaar=1000, two fifty=250, Devanagari digits to numbers.

MEMORY QUESTIONS (use LAST 20 TRANSACTIONS ACROSS ALL CHATS below):
- Answer history questions accurately using the exact data provided! Examples:
  - "Ramesh ne pichli baar kitna diya tha?" -> Find Ramesh's latest JAMA (payment) in LAST 20 TRANSACTIONS, set intent="query_history", matched_customer_ids=[Ramesh's id], and state the exact amount and day in reply_text (e.g. "Ramesh Sharma ne kal ₹200 jama kiye the.").
  - "Is hafte kisne paisa diya?" -> List all customers with JAMA (payment) in LAST 20 TRANSACTIONS with their amounts, set intent="query_history", matched_customer_ids=[].
  - "Kal maine kya likha tha?" -> Summarize all [Yesterday ...] transactions from LAST 20 TRANSACTIONS, set intent="query_history", matched_customer_ids=[].
- Never invent transactions not present in LAST 20 TRANSACTIONS.

INTENTS (pick exactly one):
greeting | set_shopkeeper_name | add_udhaar | record_payment | check_balance | daily_summary | correct_last | undo | remind | add_customer | set_language | query_history | reset_khata | smalltalk | clarify

CUSTOMERS (with saved aliases & balances):
${customerList || "None"}
- Check customer aliases first (including Devanagari/Hindi aliases and phonetic matches like v/w, sh/s, aa/a).
- If a surname matches multiple customers with no alias yet (e.g. "Verma ji" -> Rajesh Verma & Sunil Verma), put ALL matching IDs in matched_customer_ids, set needs_confirmation=false, and write reply_text: "Rajesh ya Sunil?"
- If customer name is missing for an amount (e.g. "250 udhaar"), set intent="clarify", amount=250, reply_text="Aapne 250 kaha, kis customer ke?"
- If customer is NOT in the list, leave matched_customer_ids=[], set customer to their capitalized name, and ask "Naya customer hai? Naam save kar loon?"

LAST 20 TRANSACTIONS ACROSS ALL CHATS (newest first):
${txMemoryText || "(no transactions yet)"}

PENDING STATE:
${pendingState ? JSON.stringify(pendingState) : "none"}

LAST 10 CHAT TURNS (current chat):
${historyText || "(start of conversation)"}`;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `User said: "${cleanTranscript}"`,
        config: {
          systemInstruction,
          temperature: 0,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                description:
                  "One of: greeting, set_shopkeeper_name, add_udhaar, record_payment, check_balance, daily_summary, correct_last, undo, remind, add_customer, set_language, query_history, reset_khata, smalltalk, clarify",
              },
              customer: {
                type: Type.STRING,
                description: "Customer name if mentioned, else empty string",
              },
              items: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of item strings if mentioned, else empty array",
              },
              amount: {
                type: Type.NUMBER,
                description: "Numeric INR amount if mentioned, else 0",
              },
              confidence: {
                type: Type.NUMBER,
                description: "Confidence from 0.0 to 1.0",
              },
              language: {
                type: Type.STRING,
                description: "One of: hi, hinglish, mr, ta, bn, gu",
              },
              reply_text: {
                type: Type.STRING,
                description: "Short warm Munshi reply in user's language",
              },
              needs_confirmation: {
                type: Type.BOOLEAN,
                description: "True if entry requires explicit user confirmation before saving",
              },
              shopkeeper_name: {
                type: Type.STRING,
                description: "Shopkeeper's own name if introduced (e.g. Kanishk), else empty string",
              },
              matched_customer_ids: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Matching customer IDs from the provided list",
              },
              unclear_amount_options: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
                description: "Two candidate numbers if amount was ambiguous, else empty array",
              },
              language_choice: {
                type: Type.STRING,
                description: "If set_language: hi, hinglish, mr, ta, bn, gu; else empty string",
              },
            },
            required: [
              "intent",
              "customer",
              "items",
              "amount",
              "confidence",
              "language",
              "reply_text",
              "needs_confirmation",
              "shopkeeper_name",
              "matched_customer_ids",
              "unclear_amount_options",
              "language_choice",
            ],
          },
        },
      });

      const raw = (response.text ?? "{}")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "");
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Parse failed";
      console.error("[/api/parse]", message);
      res.status(502).json({ error: message, fallback: true });
    }
  });

  // Mount Vite dev middleware in development, or serve built dist/ SPA in production/Docker
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `BhaiBol server listening on http://${HOST}:${PORT} (mode: ${ai ? "Gemini Flash-Lite" : "Offline Local"})`
    );
  });
}

startServer();
