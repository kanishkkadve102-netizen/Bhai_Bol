import type { Customer } from "../types";

// ─── Devanagari -> Roman Transliteration ────────────────────────────────────

const DEVANAGARI_VOWELS: Record<string, string> = {
  "अ": "a",
  "आ": "aa",
  "इ": "i",
  "ई": "ee",
  "उ": "u",
  "ऊ": "oo",
  "ऋ": "ri",
  "ए": "e",
  "ऐ": "ai",
  "ओ": "o",
  "औ": "au",
};

const DEVANAGARI_MATRAS: Record<string, string> = {
  "ा": "aa",
  "ि": "i",
  "ी": "ee",
  "ु": "u",
  "ू": "oo",
  "ृ": "ri",
  "े": "e",
  "ै": "ai",
  "ो": "o",
  "ौ": "au",
  "ं": "n",
  "ँ": "n",
  "ः": "h",
  "़": "",
};

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  "क": "k",
  "ख": "kh",
  "ग": "g",
  "घ": "gh",
  "ङ": "n",
  "च": "ch",
  "छ": "chh",
  "ज": "j",
  "झ": "jh",
  "ञ": "n",
  "ट": "t",
  "ठ": "th",
  "ड": "d",
  "ढ": "dh",
  "ण": "n",
  "त": "t",
  "थ": "th",
  "द": "d",
  "ध": "dh",
  "न": "n",
  "प": "p",
  "फ": "f",
  "ब": "b",
  "भ": "bh",
  "म": "m",
  "य": "y",
  "र": "r",
  "ल": "l",
  "व": "v",
  "श": "sh",
  "ष": "sh",
  "स": "s",
  "ह": "h",
  "क़": "k",
  "ख़": "kh",
  "ग़": "g",
  "ज़": "z",
  "ड़": "r",
  "ढ़": "rh",
  "फ़": "f",
};

const HALANT = "्";

/**
 * Transliterates Devanagari text into clean lowercase Roman characters so Hindi voice
 * recognition transcripts (e.g. "रमेश शर्मा", "गीता", "फातिमा") match Roman names/aliases.
 */
export function transliterateDevanagariToRoman(input: string): string {
  if (!/[\u0900-\u097F]/.test(input)) return input;

  let out = "";
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
      continue;
    }

    if (DEVANAGARI_CONSONANTS[ch]) {
      out += DEVANAGARI_CONSONANTS[ch];
      if (next === HALANT) {
        i += 1; // suppress inherent 'a'
      } else if (next && DEVANAGARI_MATRAS[next] !== undefined) {
        // matra will supply the vowel on next iteration
      } else if (next && (DEVANAGARI_CONSONANTS[next] || DEVANAGARI_VOWELS[next])) {
        // Inherent schwa mid-word
        out += "a";
      }
      continue;
    }

    if (DEVANAGARI_MATRAS[ch] !== undefined) {
      out += DEVANAGARI_MATRAS[ch];
      continue;
    }

    if (ch === HALANT) continue;

    out += ch;
  }

  return out;
}

const HONORIFIC_WORDS = new Set([
  "ji",
  "jee",
  "bhai",
  "bhaiya",
  "bhayya",
  "sahab",
  "saheb",
  "saab",
  "aunty",
  "aunti",
  "anti",
  "uncle",
  "ankal",
  "bahen",
  "behen",
  "ben",
  "bahan",
  "aapa",
  "apa",
  "didi",
  "kaka",
  "chacha",
  "sir",
  "madam",
]);

const STOP_WORDS = new Set([
  "hai",
  "hain",
  "tha",
  "the",
  "thi",
  "hey",
  "hello",
  "namaste",
  "mera",
  "naam",
  "name",
  "ka",
  "ki",
  "ke",
  "ko",
  "ne",
  "se",
  "me",
  "mein",
  "par",
  "aur",
  "ek",
  "do",
  "teen",
  "chaar",
  "char",
  "paanch",
  "sau",
  "kilo",
  "udhaar",
  "udhar",
  "baaki",
  "baki",
  "diye",
  "diya",
  "jama",
  "kar",
  "karo",
  "kardo",
  "yaad",
  "dilao",
  "kitna",
  "kitne",
  "rupaye",
  "rupee",
  "nahi",
  "nahin",
  "haan",
  "sahi",
  "packet",
  "cheeni",
  "chini",
  "tel",
  "aata",
  "atta",
  "chawal",
  "dal",
  "daal",
  "doodh",
  "chai",
  "patti",
  "aaj",
  "kal",
  "kis",
  "kisne",
  "kya",
  "likha",
  "total",
  "cash",
  "balance",
  "dhai",
  "dedh",
  "pachas",
  "hazaar",
  "hazar",
  "two",
  "fifty",
  "history",
  "dikhao",
  "entries",
  "pichli",
  "pichla",
  "baar",
  "hafta",
  "hafte",
  "paisa",
  "paise",
  "maine",
  "khata",
  "reset",
  "undo",
  "hatao",
  "naya",
  "customer",
  "save",
  "samaan",
  "rashan",
]);

/**
 * Strip Indian honorifics (ji, bhai, sahab, aunty, uncle, etc.) from a phrase.
 */
export function stripHonorifics(text: string): string {
  return text
    .split(/\s+/)
    .filter((w) => w && !HONORIFIC_WORDS.has(w.toLowerCase()))
    .join(" ")
    .trim();
}

/**
 * Phonetic canonicalizer tailored for Indian names:
 * - v/w -> v
 * - sh/s -> s
 * - aa -> a, ee/ii -> i, oo/uu -> u
 * - ph -> f
 * - z -> j
 * - collapse repeated letters
 */
export function phoneticNormalize(raw: string): string {
  const roman = transliterateDevanagariToRoman(raw).toLowerCase();
  return roman
    .replace(/[^a-z\s]/g, " ")
    .replace(/w/g, "v")
    .replace(/sh/g, "s")
    .replace(/ph/g, "f")
    .replace(/z/g, "j")
    .replace(/aa+/g, "a")
    .replace(/ee+|ii+/g, "i")
    .replace(/oo+|uu+/g, "u")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function phoneticTokenMatches(spokenWord: string, targetToken: string): boolean {
  const a = phoneticNormalize(spokenWord);
  const b = phoneticNormalize(targetToken);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    if (a.startsWith(b) || b.startsWith(a)) return true;
    const dist = levenshtein(a, b);
    const maxDist = Math.max(a.length, b.length) >= 6 ? 2 : 1;
    return dist <= maxDist;
  }
  return false;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  const clean = phrase.trim();
  if (!clean) return false;
  const pattern = new RegExp(`(?:^|\\s|[,.?!])${escapeRegExp(clean)}(?:$|\\s|[,.?!])`, "i");
  return pattern.test(haystack);
}

export function capitalizeName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}

export interface CustomerMatchResult {
  matchedIds: string[];
  spokenName: string;
  rawAliasCandidate?: string;
}

/**
 * Strong Indian customer name matching:
 * 1. Devanagari -> Roman transliteration
 * 2. Exact full-name and saved-alias checks (longest multi-word aliases first)
 * 3. Strip honorifics (ji, bhai, sahab, aunty, uncle, etc.)
 * 4. Phonetic (v/w, sh/s, aa/a) + Levenshtein matching across names & aliases
 * 5. Multi-match disambiguation returning all candidate IDs + spoken alias to learn
 * 6. Unknown customer extraction for voice creation
 */
export function matchCustomersStrong(
  rawText: string,
  customers: Customer[],
  excludeName?: string
): CustomerMatchResult {
  const originalLower = rawText.toLowerCase();
  const romanLower = transliterateDevanagariToRoman(rawText)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const phoneticFull = phoneticNormalize(rawText);
  const excludedPhonetic = excludeName ? phoneticNormalize(excludeName) : "";

  // 1. Exact full-name match (longest name first)
  const sortedByNameLen = [...customers].sort((a, b) => b.name.length - a.name.length);
  for (const c of sortedByNameLen) {
    const nameLower = c.name.toLowerCase();
    const namePhonetic = phoneticNormalize(c.name);
    if (
      containsWholePhrase(romanLower, nameLower) ||
      containsWholePhrase(phoneticFull, namePhonetic)
    ) {
      return { matchedIds: [c.id], spokenName: c.name };
    }
  }

  // 2. Saved alias match — prioritize multi-word aliases (e.g. "Sharma ji", "Geeta bahen")
  // before single-word aliases so "Sharma ji" resolves to the saved owner immediately.
  const aliasEntries: Array<{ customer: Customer; alias: string; wordCount: number }> = [];
  for (const c of customers) {
    for (const alias of c.aliases || []) {
      const clean = alias.trim();
      if (!clean) continue;
      aliasEntries.push({
        customer: c,
        alias: clean,
        wordCount: clean.split(/\s+/).length,
      });
    }
  }
  aliasEntries.sort((a, b) => b.wordCount - a.wordCount || b.alias.length - a.alias.length);

  for (const entry of aliasEntries) {
    const aliasOrig = entry.alias.toLowerCase();
    const aliasRoman = transliterateDevanagariToRoman(entry.alias)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const aliasPhonetic = phoneticNormalize(entry.alias);

    if (
      (/[\u0900-\u097F]/.test(aliasOrig) && originalLower.includes(aliasOrig)) ||
      (aliasRoman.length >= 3 && containsWholePhrase(romanLower, aliasRoman)) ||
      (aliasPhonetic.length >= 4 &&
        entry.wordCount > 1 &&
        containsWholePhrase(phoneticFull, aliasPhonetic))
    ) {
      return { matchedIds: [entry.customer.id], spokenName: entry.customer.name };
    }
  }

  // 3. Token-level phonetic + Levenshtein matching after stripping honorifics & stop words
  const strippedRoman = stripHonorifics(romanLower);
  const words = strippedRoman
    .split(/\s+/)
    .filter((w) => {
      if (w.length < 3) return false;
      if (STOP_WORDS.has(w) || HONORIFIC_WORDS.has(w)) return false;
      if (excludedPhonetic && phoneticNormalize(w) === excludedPhonetic) return false;
      return true;
    });

  const tokenHits = new Map<string, Customer[]>();
  for (const word of words) {
    const matching = customers.filter((c) => {
      const nameParts = stripHonorifics(c.name)
        .split(/\s+/)
        .filter((p) => p.length >= 3);
      const aliasParts = (c.aliases || [])
        .flatMap((a) => stripHonorifics(transliterateDevanagariToRoman(a)).split(/\s+/))
        .filter((p) => p.length >= 3);
      const allParts = [...nameParts, ...aliasParts];
      return allParts.some((part) => phoneticTokenMatches(word, part));
    });

    if (matching.length > 0) {
      tokenHits.set(word, matching);
    }
  }

  // If multiple words matched, try intersecting (e.g. "Ramesh Sharma")
  if (tokenHits.size >= 2) {
    const lists = Array.from(tokenHits.values());
    const intersection = lists[0].filter((c) =>
      lists.slice(1).every((list) => list.some((m) => m.id === c.id))
    );
    if (intersection.length === 1) {
      return { matchedIds: [intersection[0].id], spokenName: intersection[0].name };
    }
  }

  // Unique single-token match wins immediately
  for (const [, matches] of tokenHits.entries()) {
    if (matches.length === 1) {
      return { matchedIds: [matches[0].id], spokenName: matches[0].name };
    }
  }

  // Multiple customers share surname/token (e.g. "Verma ji" -> Rajesh Verma & Sunil Verma)
  for (const [word, matches] of tokenHits.entries()) {
    if (matches.length > 1) {
      // Preserve any honorific spoken right after the matched word (e.g. "verma ji")
      const honorificRegex = new RegExp(
        `\\b${escapeRegExp(word)}\\s+(ji|jee|bhai|bhaiya|sahab|saheb|aunty|uncle|bahen|aapa)\\b`,
        "i"
      );
      const hMatch = romanLower.match(honorificRegex);
      const rawAlias = hMatch ? `${word} ${hMatch[1].toLowerCase()}` : word;
      return {
        matchedIds: matches.map((m) => m.id),
        spokenName: capitalizeName(rawAlias),
        rawAliasCandidate: rawAlias,
      };
    }
  }

  // 4. Unknown customer extraction before Hindi/regional postpositions (romanized text)
  const cleanedRoman = excludeName
    ? romanLower.replace(
        new RegExp(`(?:mera naam|my name is|main hoon|i am|naam hai)\\s+${escapeRegExp(excludeName.toLowerCase())}`, "i"),
        " "
      )
    : romanLower;

  const unknownMatch = cleanedRoman.match(
    /(?:^|\s)([a-z]{3,}(?:\s+[a-z]{3,})?)\s+(?:(?:ji|bhai|bhaiya|sahab|aunty|uncle|bahen|aapa)\s+)?(?:ko|ne|ka|ke|ki|la|ku|che|na)\b/i
  );
  if (unknownMatch) {
    const candidate = stripHonorifics(unknownMatch[1]);
    const parts = candidate.toLowerCase().split(/\s+/).filter(Boolean);
    const valid =
      parts.length > 0 &&
      parts.every(
        (p) =>
          p.length >= 3 &&
          !STOP_WORDS.has(p) &&
          !HONORIFIC_WORDS.has(p) &&
          phoneticNormalize(p) !== excludedPhonetic
      );
    if (valid) {
      return { matchedIds: [], spokenName: capitalizeName(candidate) };
    }
  }

  return { matchedIds: [], spokenName: "" };
}
