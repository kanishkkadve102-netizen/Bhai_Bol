import type {
  Customer,
  LanguageCode,
  ParsedUtterance,
  PendingState,
} from "../types";
import { extractAmountFromText } from "./indianNumbers";
import {
  capitalizeName,
  matchCustomersStrong,
  transliterateDevanagariToRoman,
} from "./nameMatcher";
import { detectLanguageFromSpeech, MUNSHI_COPY } from "../i18n/languages";

const CONFIRM_REGEX =
  /^\s*(haan|han|ha|sahi|sahi hai|bilkul|bilkul sahi|ji|ji haan|theek|theek hai|thik|thik hai|ho|hoy|aam|aama|yes|ok|okay|barobar|barabar|save kar|kar lo|kar do|likh do|हाँ|हां|सही|ठीक)\b/i;

const DENY_REGEX =
  /^\s*(nahi|nahin|na|nai|galat|mat|mat likho|cancel|rehne do|nako|illai|vendam|naa|no|नहीं|नही|गलत)\b/i;

const UNDO_REGEX =
  /(pichli|pichla|last|aakhiri|magchi|mundhaiya|aager|pahelani|पिछली).*(hatao|hatado|delete|mitao|wapas|undo|kadh|neekku|mucho|हटाओ)|\bundo\b|wapas karo|entry hatao/i;

const RESET_KHATA_REGEX =
  /(reset khata|khata reset|khata saaf|saara khata mitao|clear ledger|reset ledger)/i;

const REMINDER_REGEX =
  /(yaad dilao|yaad dila|reminder|sandesh|message bhejo|whatsapp|bhejo|athvan|ninaivuttal|याद दिलाओ)/i;

const MEMORY_HISTORY_REGEX =
  /(pichli baar|last time|is hafte|iss hafte|this week|kal maine|kal kya|kal ki|yesterday|kisne paisa|kisne diye|kisne jama|kitna diya tha|kya likha tha|history|pichli entries|pichle hisab|purana hisab|records|khata dikhao|entries dikhao|statement|len den)/i;

const SUMMARY_REGEX =
  /(aaj kis kis|kis kis ka|sabka baaki|sabka hisab|kitne logo|pending list|daily summary|total baaki|aaj ka hisab|kul baaki|indraya|ajker|aaj na|आज किस किस)/i;

const BALANCE_REGEX =
  /(kitna baaki|kitna baki|kitna hisab|kitna total|balance|baaki hai|baki hai|hisab batao|kiti baaki|evvalavu baaki|koto baki|ketla baaki|कितना बाकी)/i;

const PAYMENT_REGEX =
  /(udhaar jama|jama kar|jama karo|jama|diye|diya|de gaya|de gayi|cash diya|paid|bhar diya|wapas|koduthaar|dilen|aapya|kele|दिए|दिया|जमा)/i;

const UDHAAR_REGEX =
  /(udhaar|udhar|baki|baaki|likho|likh do|daal do|khate|kadan|cheeni|tel|aata|chawal|dal|doodh|sabzi|rashan|packet|kilo|dawai|उधार|लिखो)/i;

const GREETING_REGEX =
  /^\s*(namaste|namaskar|namaskaar|hello|hi|hey|vanakkam|kem cho|ram ram|pranam|salaam|नमस्ते|नमस्कार)\b/i;

const SHOPKEEPER_NAME_REGEX =
  /(?:mera naam|my name is|main hoon|i am|naam hai)\s+([a-zA-Z\u0900-\u097F]{2,20})/i;

const ADD_CUSTOMER_REGEX =
  /(?:naya customer|new customer|customer jodo|naam jodo|add customer)\s+([a-zA-Z\u0900-\u097F]{2,}(?:\s+[a-zA-Z\u0900-\u097F]{2,})?)/i;

function extractItemsList(text: string): string[] {
  const roman = transliterateDevanagariToRoman(text);
  const itemKeywords = [
    "cheeni",
    "chini",
    "sugar",
    "tel",
    "oil",
    "aata",
    "atta",
    "chawal",
    "rice",
    "dal",
    "daal",
    "doodh",
    "milk",
    "chai",
    "patti",
    "namak",
    "masala",
    "sabun",
    "soap",
    "biscuit",
    "bread",
    "sabzi",
    "aloo",
    "pyaz",
    "tamatar",
    "dawai",
    "medicine",
    "rashan",
    "ration",
    "cement",
    "paint",
    "keel",
    "pipe",
    "packet",
    "maggi",
    "ghee",
    "besan",
    "sooji",
    "poha",
  ];

  const found: string[] = [];
  const phraseRegex =
    /\b((?:ek|do|teen|chaar|char|paanch|aadha|\d+)\s*(?:kilo|kg|gram|gm|litre|liter|packet|bottle)?\s*(?:cheeni|chini|sugar|tel\s*packet|tel|oil|aata|atta|chawal|rice|dal|daal|doodh|milk|chai|namak|sabun|biscuit|sabzi|aloo|pyaz|tamatar|dawai|rashan|ghee|besan|poha|maggi))\b/gi;
  for (const m of roman.matchAll(phraseRegex)) {
    found.push(m[1].trim());
  }
  if (found.length > 0) return found;

  const lower = roman.toLowerCase();
  for (const kw of itemKeywords) {
    if (lower.includes(kw)) found.push(kw);
  }
  return found.slice(0, 4);
}

/**
 * Ultra-fast local rule parser with strong Devanagari + phonetic + Levenshtein matching.
 * Returns confidence >= 0.85 for crisp, unambiguous shop commands so they execute in ~1-3ms
 * with zero network delay; returns lower confidence on rich memory questions / free-form
 * sentences so Gemini Flash-Lite handles them (or falls back smoothly when offline).
 */
export function parseUtteranceLocally(
  rawTranscript: string,
  language: LanguageCode,
  customers: Customer[],
  pendingState: PendingState | null,
  shopkeeperName: string,
  quickMode: boolean
): ParsedUtterance {
  const text = rawTranscript.trim();
  const romanText = transliterateDevanagariToRoman(text);

  const nameIntroMatch = text.match(SHOPKEEPER_NAME_REGEX);
  const extractedShopkeeperName = nameIntroMatch
    ? capitalizeName(transliterateDevanagariToRoman(nameIntroMatch[1]))
    : "";

  const { amount, unclearOptions } = extractAmountFromText(text);
  const { matchedIds, spokenName, rawAliasCandidate } = matchCustomersStrong(
    text,
    customers,
    extractedShopkeeperName
  );
  const items = extractItemsList(text);
  const langChoice = detectLanguageFromSpeech(text);
  const isConfirm = CONFIRM_REGEX.test(text) || CONFIRM_REGEX.test(romanText);
  const isDeny = DENY_REGEX.test(text) || DENY_REGEX.test(romanText);

  const base: Omit<
    ParsedUtterance,
    "intent" | "confidence" | "reply_text" | "needs_confirmation"
  > = {
    customer: spokenName,
    items,
    amount,
    language: (langChoice || language) as LanguageCode,
    shopkeeper_name: extractedShopkeeperName,
    matched_customer_ids: matchedIds,
    spoken_alias: rawAliasCandidate,
    unclear_amount_options: unclearOptions,
    language_choice: "",
    isConfirmation: isConfirm,
    isDenial: isDeny,
    source: "local",
  };

  // 1. Explicit numeric ambiguity ("250 ya 520")
  if (unclearOptions.length === 2) {
    return {
      ...base,
      intent: "clarify",
      amount: 0,
      confidence: 0.9,
      needs_confirmation: false,
      reply_text: MUNSHI_COPY.lowConfidenceAmount(unclearOptions[0], unclearOptions[1]),
    };
  }

  // 2. Pending confirmation / reset confirm / new customer / disambiguation / missing info
  if (pendingState) {
    if (
      pendingState.kind === "confirm_reset" ||
      pendingState.kind === "confirm_entry" ||
      pendingState.kind === "new_customer"
    ) {
      if (
        pendingState.kind === "confirm_entry" &&
        isDeny &&
        (amount > 0 || spokenName)
      ) {
        return {
          ...base,
          intent: "correct_last",
          confidence: 0.94,
          needs_confirmation: true,
          reply_text: "",
        };
      }
      if (isConfirm && text.split(/\s+/).length <= 5) {
        return {
          ...base,
          intent: pendingState.action,
          confidence: 0.98,
          needs_confirmation: false,
          isConfirmation: true,
          reply_text: "",
        };
      }
      if (isDeny && text.split(/\s+/).length <= 5) {
        return {
          ...base,
          intent: "clarify",
          confidence: 0.97,
          needs_confirmation: false,
          isDenial: true,
          reply_text:
            pendingState.kind === "confirm_reset"
              ? "Theek hai, khata reset radd kar diya."
              : MUNSHI_COPY.cancelledAskCorrect(language),
        };
      }
    }

    if (pendingState.kind === "disambiguate_customer" && matchedIds.length === 1) {
      return {
        ...base,
        intent: pendingState.action,
        confidence: 0.96,
        needs_confirmation: false,
        reply_text: "",
      };
    }

    if (
      (pendingState.kind === "missing_amount" && amount > 0) ||
      (pendingState.kind === "missing_customer" &&
        (matchedIds.length > 0 || Boolean(spokenName)))
    ) {
      return {
        ...base,
        intent: pendingState.action,
        confidence: 0.94,
        needs_confirmation: false,
        reply_text: "",
      };
    }
  }

  // 3. Reset khata command (requires spoken or tapped confirmation before wiping)
  if (RESET_KHATA_REGEX.test(romanText)) {
    return {
      ...base,
      intent: "reset_khata",
      customer: "",
      matched_customer_ids: [],
      items: [],
      amount: 0,
      confidence: 0.97,
      needs_confirmation: true,
      reply_text: "Kya aap poora khata reset karna chahte hain? Haan ya Nahi bolein.",
    };
  }

  // 4. Undo always instant
  if (UNDO_REGEX.test(text) || UNDO_REGEX.test(romanText)) {
    return {
      ...base,
      intent: "undo",
      customer: "",
      matched_customer_ids: [],
      items: [],
      amount: 0,
      confidence: 0.96,
      needs_confirmation: false,
      reply_text: "",
    };
  }

  // 5. Correct last entry directly ("Nahi, 240 karo")
  if (isDeny && amount > 0) {
    return {
      ...base,
      intent: "correct_last",
      confidence: 0.9,
      needs_confirmation: false,
      reply_text: "",
    };
  }

  // 6. Explicit add customer ("Naya customer Vikram jodo")
  const addCustMatch = text.match(ADD_CUSTOMER_REGEX);
  if (addCustMatch) {
    const newName = capitalizeName(transliterateDevanagariToRoman(addCustMatch[1]));
    return {
      ...base,
      intent: "add_customer",
      customer: newName,
      matched_customer_ids: [],
      confidence: 0.92,
      needs_confirmation: false,
      reply_text: `${newName} khate mein jod diya.`,
    };
  }

  // 7. Language switch ("Marathi mein baat karo", "Hindi", "Tamil")
  if (
    langChoice &&
    (text.split(/\s+/).length <= 5 || /bhasha|language|baat|bolo/i.test(romanText))
  ) {
    return {
      ...base,
      intent: "set_language",
      customer: "",
      matched_customer_ids: [],
      amount: 0,
      language: langChoice,
      language_choice: langChoice,
      confidence: 0.94,
      needs_confirmation: false,
      reply_text: MUNSHI_COPY.languageSwitched(langChoice),
    };
  }

  // 8. Reminder ("Ramesh ko yaad dilao")
  if (REMINDER_REGEX.test(text) || REMINDER_REGEX.test(romanText)) {
    return {
      ...base,
      intent: "remind",
      confidence: matchedIds.length > 0 || spokenName ? 0.93 : 0.78,
      needs_confirmation: false,
      reply_text: "",
    };
  }

  // 9. Historical / cross-chat memory queries:
  // "Ramesh ne pichli baar kitna diya tha?", "Is hafte kisne paisa diya?", "Kal maine kya likha tha?"
  // Route complex memory questions to Gemini (confidence 0.76) when online,
  // and handle accurately via local Dexie history fallback when offline!
  if (MEMORY_HISTORY_REGEX.test(romanText)) {
    const isRichMemoryQuestion =
      /(pichli baar|last time|is hafte|iss hafte|this week|kal maine|kal kya|yesterday|kisne paisa|kitna diya tha|kya likha tha)/i.test(
        romanText
      );
    return {
      ...base,
      intent: "query_history",
      confidence: isRichMemoryQuestion ? 0.76 : matchedIds.length > 0 ? 0.92 : 0.76,
      needs_confirmation: false,
      reply_text: "",
    };
  }

  // 10. Daily summary ("Aaj kis kis ka baaki hai?")
  if (SUMMARY_REGEX.test(text) || SUMMARY_REGEX.test(romanText)) {
    return {
      ...base,
      intent: "daily_summary",
      customer: "",
      matched_customer_ids: [],
      amount: 0,
      confidence: 0.95,
      needs_confirmation: false,
      reply_text: "",
    };
  }

  // 11. Check balance ("Ramesh ka kitna baaki hai?", "रमेश का कितना बाकी है?")
  if ((BALANCE_REGEX.test(text) || BALANCE_REGEX.test(romanText)) && amount === 0) {
    return {
      ...base,
      intent: "check_balance",
      confidence: matchedIds.length > 0 || spokenName ? 0.94 : 0.86,
      needs_confirmation: false,
      reply_text: "",
    };
  }

  // 12. Record payment ("Ramesh ne 200 diye", "Sharma ji ke 450 udhaar jama kar do")
  if (
    (PAYMENT_REGEX.test(text) || PAYMENT_REGEX.test(romanText)) &&
    (amount > 0 || spokenName)
  ) {
    const isComplex = Boolean(extractedShopkeeperName);
    return {
      ...base,
      intent: "record_payment",
      items: items.length > 0 ? items : ["Cash jama"],
      confidence:
        !isComplex && amount > 0 && matchedIds.length === 1
          ? 0.93
          : isComplex
          ? 0.74
          : 0.88,
      needs_confirmation: !quickMode || amount > 500,
      reply_text: "",
    };
  }

  // 13. Add udhaar ("Ramesh ko 250 udhaar", "Verma ji ko 300 udhaar", "Winod ko 150 udhaar")
  if (
    UDHAAR_REGEX.test(text) ||
    UDHAAR_REGEX.test(romanText) ||
    (spokenName && amount > 0)
  ) {
    const isComplex = Boolean(extractedShopkeeperName);
    return {
      ...base,
      intent: "add_udhaar",
      items: items.length > 0 ? items : ["Kirana samaan"],
      confidence:
        !isComplex && amount > 0 && (matchedIds.length >= 1 || Boolean(spokenName))
          ? 0.92
          : isComplex
          ? 0.74
          : amount > 0
          ? 0.86
          : 0.72,
      needs_confirmation: !quickMode || amount > 500,
      reply_text: "",
    };
  }

  // 14. Pure shopkeeper name introduction ("Mera naam Kanishk hai")
  if (extractedShopkeeperName && amount === 0) {
    return {
      ...base,
      intent: "set_shopkeeper_name",
      customer: "",
      matched_customer_ids: [],
      confidence: 0.94,
      needs_confirmation: false,
      reply_text: MUNSHI_COPY.rememberedName(language, extractedShopkeeperName),
    };
  }

  // 15. Pure greeting ("Namaste")
  if (
    (GREETING_REGEX.test(text) || GREETING_REGEX.test(romanText)) &&
    text.split(/\s+/).length <= 4
  ) {
    return {
      ...base,
      intent: "greeting",
      customer: "",
      matched_customer_ids: [],
      confidence: 0.95,
      needs_confirmation: false,
      reply_text: MUNSHI_COPY.greeting(language, shopkeeperName),
    };
  }

  // 16. Amount heard with no customer ("250")
  if (amount > 0 && !spokenName) {
    return {
      ...base,
      intent: "clarify",
      confidence: 0.75,
      needs_confirmation: false,
      reply_text: MUNSHI_COPY.askWhichCustomerForAmount(amount),
    };
  }

  // 17. Fallback clarify — low confidence so Gemini handles free conversation first when online
  return {
    ...base,
    intent: "clarify",
    confidence: 0.45,
    needs_confirmation: false,
    reply_text: MUNSHI_COPY.specificClarify(text),
  };
}
