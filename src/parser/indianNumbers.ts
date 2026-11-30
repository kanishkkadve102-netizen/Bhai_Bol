import type { LanguageCode } from "../types";

const DEVANAGARI_MAP: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

export function normalizeDigits(input: string): string {
  return input.replace(/[०-९]/g, (d) => DEVANAGARI_MAP[d] ?? d);
}

const COMPOUND_PHRASES: Array<[RegExp, number]> = [
  [/\b(?:dhai|dhaai|adai)\s*hazaar\b|\b(?:dhai|dhaai)\s*hazar\b/i, 2500],
  [/\b(?:dedh|derh)\s*hazaar\b|\b(?:dedh|derh)\s*hazar\b/i, 1500],
  [/\b(?:sawa|sava)\s*hazaar\b|\b(?:sawa|sava)\s*hazar\b/i, 1250],
  [/\b(?:saadhe|sadhe|sade)\s*do\s*hazaar\b/i, 2500],
  [/\b(?:saadhe|sadhe|sade)\s*teen\s*hazaar\b/i, 3500],
  [/\b(?:dhai|dhaai|adai)\s*sau\b|\b(?:dhai|dhaai)\s*so\b/i, 250],
  [/\b(?:dedh|derh)\s*sau\b|\b(?:dedh|derh)\s*so\b/i, 150],
  [/\b(?:sawa|sava)\s*sau\b|\b(?:sawa|sava)\s*so\b/i, 125],
  [/\b(?:paune|pone)\s*do\s*sau\b/i, 175],
  [/\b(?:sawa|sava)\s*do\s*sau\b/i, 225],
  [/\b(?:saadhe|sadhe|sade)\s*teen\s*sau\b/i, 350],
  [/\b(?:saadhe|sadhe|sade)\s*chaar\s*sau\b|\b(?:saadhe|sadhe|sade)\s*char\s*sau\b/i, 450],
  [/\b(?:saadhe|sadhe|sade)\s*paanch\s*sau\b|\b(?:saadhe|sadhe|sade)\s*panch\s*sau\b/i, 550],
  [/\b(?:saadhe|sadhe|sade)\s*chhe\s*sau\b/i, 650],
  [/\b(?:saadhe|sadhe|sade)\s*saat\s*sau\b/i, 750],
  [/\btwo\s*fifty\b/i, 250],
  [/\bone\s*fifty\b/i, 150],
  [/\bthree\s*fifty\b/i, 350],
  [/\bfour\s*fifty\b/i, 450],
  [/\bfive\s*fifty\b/i, 550],
  [/\btwo\s*twenty\b/i, 220],
  [/\btwo\s*forty\b/i, 240],
  [/\bfive\s*twenty\b/i, 520],
  [/\btwo\s*hundred\s*(?:and\s*)?fifty\b/i, 250],
  [/\bone\s*hundred\s*(?:and\s*)?fifty\b/i, 150],
  [/\bdo\s*sau\s*pachas\b|\bdo\s*sau\s*pachaas\b/i, 250],
  [/\bchaar\s*sau\s*pachas\b|\bchar\s*sau\s*pachaas\b/i, 450],
  [/\bteen\s*sau\s*pachas\b/i, 350],
  [/\bpaanch\s*sau\s*bees\b/i, 520],
  [/\bdo\s*hazaar\s*chaar\s*sau\s*pachaas\b|\bdo\s*hazar\s*char\s*sau\s*pachas\b/i, 2450],
  [/\bdo\s*hazaar\s*paanch\s*sau\b|\bdo\s*hazar\s*panch\s*sau\b/i, 2500],
  [/\bteen\s*hazaar\s*do\s*sau\b|\bteen\s*hazar\s*do\s*sau\b/i, 3200],
  [/ढाई\s*सौ/, 250],
  [/डेढ़\s*सौ|डेढ\s*सौ/, 150],
  [/पचास/, 50],
  [/दो\s*हज़ार|दो\s*हजार/, 2000],
  [/एक\s*हज़ार|एक\s*हजार/, 1000],
];

const WORD_VALUES: Record<string, number> = {
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  chaar: 4,
  char: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhe: 6,
  cheh: 6,
  six: 6,
  saat: 7,
  sat: 7,
  seven: 7,
  aath: 8,
  ath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
  gyarah: 11,
  barah: 12,
  pandrah: 15,
  fifteen: 15,
  bees: 20,
  bis: 20,
  twenty: 20,
  pachis: 25,
  pachchis: 25,
  tees: 30,
  tis: 30,
  thirty: 30,
  chalis: 40,
  chaalis: 40,
  forty: 40,
  pachas: 50,
  pachaas: 50,
  fifty: 50,
  saath: 60,
  sath: 60,
  sixty: 60,
  sattar: 70,
  seventy: 70,
  assi: 80,
  eighty: 80,
  nabbe: 90,
  ninety: 90,
  sau: 100,
  so: 100,
  hundred: 100,
  hazaar: 1000,
  hazar: 1000,
  thousand: 1000,
};

/**
 * Extracts monetary amount(s) from Hindi, Hinglish, regional, Devanagari, or English utterances.
 * Ignores item quantities such as "do kilo cheeni" or "ek tel packet".
 */
export function extractAmountFromText(rawText: string): {
  amount: number;
  unclearOptions: number[];
} {
  const text = normalizeDigits(rawText).replace(/,/g, "");

  // Detect explicit ambiguity patterns like "250 ya 520"
  const ambiguityMatch = text.match(/(\d{2,6})\s*(?:ya|or|\/)\s*(\d{2,6})/i);
  if (ambiguityMatch) {
    return {
      amount: 0,
      unclearOptions: [Number(ambiguityMatch[1]), Number(ambiguityMatch[2])],
    };
  }

  // Strip quantity phrases like "2 kilo", "1 kg", "ek tel packet", "2 packet", "1 litre", "500 gram"
  const withoutQuantities = text
    .replace(
      /\b(?:\d+|ek|do|teen|chaar|char|paanch|panch|aadha|adha|one|two|three)\s+(?:[a-z]+\s+)?(?:kg|kilo|kilogram|gram|gm|g|litre|liter|ltr|packet|pkt|bottle|dibba|bag|balti|piece|pcs|dozen)\b/gi,
      " "
    )
    .replace(
      /\b(?:\d+|ek|do|teen|chaar|char|paanch|panch|aadha|adha|one|two|three)\s*(?:kg|kilo|gm|ltr|pkt)\b/gi,
      " "
    );

  // 1. Check explicit digits (prefer the last currency number in the sentence)
  const digitMatches = Array.from(
    withoutQuantities.matchAll(/(?:₹|rs\.?\s*)?(\d+(?:\.\d{1,2})?)/gi)
  )
    .map((m) => Number(m[1]))
    .filter((n) => !Number.isNaN(n) && n > 0);

  if (digitMatches.length > 0) {
    return {
      amount: Math.round(digitMatches[digitMatches.length - 1]),
      unclearOptions: [],
    };
  }

  // 2. Check compound Indian spoken phrases
  for (const [pattern, value] of COMPOUND_PHRASES) {
    if (pattern.test(withoutQuantities)) {
      return { amount: value, unclearOptions: [] };
    }
  }

  // 3. Parse sequential spoken number words ("do hazaar teen sau pachas", "paanch sau", "pachas")
  const tokens = withoutQuantities
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let foundNumberWord = false;

  for (const token of tokens) {
    const val = WORD_VALUES[token];
    if (val === undefined) {
      if (foundNumberWord && (total > 0 || current > 0)) {
        break;
      }
      continue;
    }
    foundNumberWord = true;
    if (val === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (val === 100) {
      current = (current || 1) * 100;
    } else {
      current += val;
    }
  }

  const parsed = total + current;
  return { amount: parsed > 0 ? parsed : 0, unclearOptions: [] };
}

const HINDI_UNITS = [
  "",
  "ek",
  "do",
  "teen",
  "chaar",
  "paanch",
  "chhe",
  "saat",
  "aath",
  "nau",
  "das",
  "gyarah",
  "barah",
  "terah",
  "chaudah",
  "pandrah",
  "solah",
  "satrah",
  "atharah",
  "unnees",
];

const HINDI_TENS_MAP: Record<number, string> = {
  20: "bees",
  25: "pachchees",
  30: "tees",
  40: "chaalees",
  50: "pachaas",
  60: "saath",
  70: "sattar",
  80: "assi",
  90: "nabbe",
};

function twoDigitsHindi(n: number): string {
  if (n === 0) return "";
  if (n < 20) return HINDI_UNITS[n];
  if (HINDI_TENS_MAP[n]) return HINDI_TENS_MAP[n];
  const tens = Math.floor(n / 10) * 10;
  const rem = n % 10;
  const tensWord = HINDI_TENS_MAP[tens] ?? String(tens);
  return rem > 0 ? `${tensWord} ${HINDI_UNITS[rem]}` : tensWord;
}

const EN_UNITS = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const EN_TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

function twoDigitsEnglish(n: number): string {
  if (n === 0) return "";
  if (n < 20) return EN_UNITS[n];
  const tens = Math.floor(n / 10);
  const rem = n % 10;
  return rem > 0 ? `${EN_TENS[tens]} ${EN_UNITS[rem]}` : EN_TENS[tens];
}

/**
 * Converts amounts (especially > ₹2,000) into full spoken words so the Munshi reads them clearly.
 */
export function amountToFullWords(amount: number, lang: LanguageCode): string {
  const n = Math.round(Math.abs(amount));
  if (n === 0) return "shunya rupaye";

  if (lang === "hinglish") {
    const parts: string[] = [];
    const lakh = Math.floor(n / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const hundred = Math.floor((n % 1000) / 100);
    const rest = n % 100;
    if (lakh) parts.push(`${twoDigitsEnglish(lakh)} lakh`);
    if (thousand) parts.push(`${twoDigitsEnglish(thousand)} thousand`);
    if (hundred) parts.push(`${EN_UNITS[hundred]} hundred`);
    if (rest) parts.push(twoDigitsEnglish(rest));
    return `${parts.join(" ")} rupees`;
  }

  const parts: string[] = [];
  const lakh = Math.floor(n / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (lakh) parts.push(`${twoDigitsHindi(lakh)} laakh`);
  if (thousand) parts.push(`${twoDigitsHindi(thousand)} hazaar`);
  if (hundred) parts.push(`${HINDI_UNITS[hundred]} sau`);
  if (rest) parts.push(twoDigitsHindi(rest));

  const currencyByLang: Record<LanguageCode, string> = {
    hi: "rupaye",
    hinglish: "rupees",
    mr: "rupaye",
    ta: "roobai",
    bn: "taka",
    gu: "rupiya",
  };

  return `${parts.join(" ")} ${currencyByLang[lang] || "rupaye"}`;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}
