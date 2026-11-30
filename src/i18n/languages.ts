import type { LanguageCode } from "../types";
import { amountToFullWords } from "../parser/indianNumbers";

export interface LanguageMeta {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  speechLocale: string;
  micIdleLabel: string;
  listeningLabel: string;
  thinkingLabel: string;
  speakingLabel: string;
  readyLabel: string;
}

export const LANGUAGE_META: Record<LanguageCode, LanguageMeta> = {
  hi: {
    code: "hi",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    speechLocale: "hi-IN",
    micIdleLabel: "बोलने के लिए टैप करें",
    listeningLabel: "Sun raha hoon",
    thinkingLabel: "Soch raha hoon",
    speakingLabel: "Bol raha hoon",
    readyLabel: "Taiyaar",
  },
  hinglish: {
    code: "hinglish",
    label: "Hinglish",
    nativeLabel: "Hinglish",
    speechLocale: "en-IN",
    micIdleLabel: "Tap once to talk",
    listeningLabel: "Sun raha hoon",
    thinkingLabel: "Soch raha hoon",
    speakingLabel: "Bol raha hoon",
    readyLabel: "Taiyaar",
  },
  mr: {
    code: "mr",
    label: "Marathi",
    nativeLabel: "मराठी",
    speechLocale: "mr-IN",
    micIdleLabel: "बोलण्यासाठी टॅप करा",
    listeningLabel: "Sun raha hoon",
    thinkingLabel: "Vichar karat aahe",
    speakingLabel: "Bolat aahe",
    readyLabel: "Tayar",
  },
  ta: {
    code: "ta",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    speechLocale: "ta-IN",
    micIdleLabel: "பேச ஒருமுறை தட்டவும்",
    listeningLabel: "Sun raha hoon",
    thinkingLabel: "Yosikkiren",
    speakingLabel: "Pesugiren",
    readyLabel: "Thayaar",
  },
  bn: {
    code: "bn",
    label: "Bengali",
    nativeLabel: "বাংলা",
    speechLocale: "bn-IN",
    micIdleLabel: "বলতে একবার ট্যাপ করুন",
    listeningLabel: "Sun raha hoon",
    thinkingLabel: "Bhabchhi",
    speakingLabel: "Bolchhi",
    readyLabel: "Prostut",
  },
  gu: {
    code: "gu",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    speechLocale: "gu-IN",
    micIdleLabel: "બોલવા માટે ટૅપ કરો",
    listeningLabel: "Sun raha hoon",
    thinkingLabel: "Vicharu chhu",
    speakingLabel: "Bolu chhu",
    readyLabel: "Taiyaar",
  },
};

export function detectLanguageFromSpeech(text: string): LanguageCode | null {
  const t = text.toLowerCase();
  if (/hinglish|english/i.test(t)) return "hinglish";
  if (/marathi|मराठी/i.test(t)) return "mr";
  if (/tamil|தமிழ்/i.test(t)) return "ta";
  if (/bengali|bangla|বাংলা/i.test(t)) return "bn";
  if (/gujarati|ગુજરાતી/i.test(t)) return "gu";
  if (/hindi|हिन्दी|हिंदी/i.test(t)) return "hi";
  return null;
}

/**
 * Short, warm, respectful Munshi voice replies (kept under 12 words).
 */
export const MUNSHI_COPY = {
  greeting(lang: LanguageCode, shopkeeperName?: string): string {
    const honorific = shopkeeperName ? `${shopkeeperName} ji` : "ji";
    switch (lang) {
      case "mr":
        return `Namaskar ${honorific}! Khate tayar aahe, bola.`;
      case "ta":
        return `Vanakkam ${honorific}! Kanakku thayaar, sollungal.`;
      case "bn":
        return `Namaskar ${honorific}! Khata prostut, bolun.`;
      case "gu":
        return `Namaste ${honorific}! Khatu taiyaar chhe, bolo.`;
      default:
        return `Namaste ${honorific}! Khata taiyaar hai, boliye.`;
    }
  },

  rememberedName(lang: LanguageCode, name: string): string {
    switch (lang) {
      case "mr":
        return `Namaskar ${name} ji! Naav lakshat thevle.`;
      case "ta":
        return `Vanakkam ${name} ji! Peyar ninaivil vaithen.`;
      case "bn":
        return `Namaskar ${name} ji! Naam mone rakhlam.`;
      case "gu":
        return `Namaste ${name} ji! Naam yaad rakhyu.`;
      default:
        return `Namaste ${name} ji! Naam yaad rakh liya.`;
    }
  },

  languageSwitched(lang: LanguageCode): string {
    switch (lang) {
      case "mr":
        return "Barobar, aata Marathi madhe bolu.";
      case "ta":
        return "Sari, ini Tamizhil pesalam.";
      case "bn":
        return "Thik achhe, ekhon Banglay bolbo.";
      case "gu":
        return "Barabar, have Gujaratima vat karshu.";
      case "hinglish":
        return "Theek hai, ab Hinglish mein baat karenge.";
      default:
        return "Theek hai ji, ab Hindi mein baat karenge.";
    }
  },

  quickSaved(lang: LanguageCode): string {
    switch (lang) {
      case "mr":
        return "Lihun thevle. Chook zalyas 'undo' bola.";
      case "ta":
        return "Eludhi vitten. Thavaru endral 'undo' sollungal.";
      case "bn":
        return "Likhe nilam. Bhul hole 'undo' bolun.";
      case "gu":
        return "Lakhi lidhu. Bhool hoy toh 'undo' bolo.";
      default:
        return "Likh liya. Galat ho toh 'undo' boliye.";
    }
  },

  confirmUdhaar(
    lang: LanguageCode,
    customer: string,
    amount: number,
    newBal: number
  ): string {
    if (amount > 2000) {
      const words = amountToFullWords(amount, lang);
      return `${customer}, ${words} udhaar, ab ${newBal}. Sahi hai?`;
    }
    switch (lang) {
      case "mr":
        return `${customer}, ${amount} udhaar, aata ${newBal}. Barobar?`;
      case "ta":
        return `${customer}, ${amount} kadan, ippo ${newBal}. Sariyaa?`;
      case "bn":
        return `${customer}, ${amount} baki, ekhon ${newBal}. Thik?`;
      case "gu":
        return `${customer}, ${amount} udhaar, have ${newBal}. Barabar?`;
      default:
        return `${customer}, ${amount} udhaar, ab ${newBal}. Sahi hai?`;
    }
  },

  confirmPayment(
    lang: LanguageCode,
    customer: string,
    amount: number,
    newBal: number
  ): string {
    if (amount > 2000) {
      const words = amountToFullWords(amount, lang);
      return `${customer}, ${words} jama, ab ${newBal} baaki. Sahi hai?`;
    }
    switch (lang) {
      case "mr":
        return `${customer}, ${amount} jama, aata ${newBal} baaki. Barobar?`;
      case "ta":
        return `${customer}, ${amount} varavu, ippo ${newBal} baaki. Sariyaa?`;
      case "bn":
        return `${customer}, ${amount} joma, ekhon ${newBal} baki. Thik?`;
      case "gu":
        return `${customer}, ${amount} jama, have ${newBal} baaki. Barabar?`;
      default:
        return `${customer}, ${amount} jama, ab ${newBal} baaki. Sahi hai?`;
    }
  },

  savedEntry(lang: LanguageCode, customer: string, newBal: number): string {
    switch (lang) {
      case "mr":
        return `Lihile ji. ${customer}, aata ${newBal} baaki.`;
      case "ta":
        return `Eludhi vitten. ${customer}, ippo ${newBal} baaki.`;
      case "bn":
        return `Likhe nilam. ${customer}, ekhon ${newBal} baki.`;
      case "gu":
        return `Lakhi lidhu. ${customer}, have ${newBal} baaki.`;
      default:
        return `Likh liya ji. ${customer}, ab ${newBal} baaki.`;
    }
  },

  balanceReply(lang: LanguageCode, customer: string, balance: number): string {
    switch (lang) {
      case "mr":
        return `${customer} che ${balance} rupaye baaki.`;
      case "ta":
        return `${customer} ku ${balance} roobai baaki.`;
      case "bn":
        return `${customer}-er ${balance} taka baki.`;
      case "gu":
        return `${customer} na ${balance} rupiya baaki.`;
      default:
        return `${customer} ka ${balance} rupaye baaki hai.`;
    }
  },

  dailySummary(lang: LanguageCode, topFive: Array<{ name: string; balance: number }>): string {
    if (topFive.length === 0) return "Aaj kisi ka baaki nahi hai.";
    const listText = topFive.map((c) => `${c.name.split(" ")[0]} ${c.balance}`).join(", ");
    switch (lang) {
      case "mr":
        return `Pramukh baaki: ${listText}.`;
      case "ta":
        return `Mukkiya baaki: ${listText}.`;
      case "bn":
        return `Shera baki: ${listText}.`;
      case "gu":
        return `Mukhya baaki: ${listText}.`;
      default:
        return `Sabse zyada baaki: ${listText}.`;
    }
  },

  historyReply(lang: LanguageCode, customer: string, count: number): string {
    if (count === 0) return `${customer} ki koi entry nahi mili.`;
    switch (lang) {
      case "mr":
        return `${customer} chya shevatchya ${count} entries dakhavlya.`;
      case "ta":
        return `${customer} kadaisi ${count} padhivugal kaattappattadhu.`;
      case "bn":
        return `${customer}-er shesh ${count} entry dekhano holo.`;
      case "gu":
        return `${customer} ni chhelli ${count} entries dekhadi.`;
      default:
        return `${customer} ki pichli ${count} entries dikha di.`;
    }
  },

  reminderMessage(lang: LanguageCode, customer: string, balance: number, shopName: string): string {
    const firstName = customer.split(" ")[0] || customer;
    switch (lang) {
      case "mr":
        return `Namaskar ${firstName} ji, tumche ₹${balance} baaki aahet, soyi pramane dyaave. — ${shopName}`;
      case "ta":
        return `Vanakkam ${firstName} avargale, ungal ₹${balance} baaki ulladhu, vasadhiyana podhu tharavum. — ${shopName}`;
      case "bn":
        return `Namaskar ${firstName} ji, apnar ₹${balance} baki achhe, shubidha moto diye deben. — ${shopName}`;
      case "gu":
        return `Namaste ${firstName} bhai, tamara ₹${balance} baaki chhe, suvidha hoy tyare aapsho. — ${shopName}`;
      default:
        return `Namaste ${firstName} ji, aapka ₹${balance} baaki hai, jab suvidha ho dijiye. — ${shopName}`;
    }
  },

  reminderSpoken(lang: LanguageCode, customer: string): string {
    const firstName = customer.split(" ")[0] || customer;
    switch (lang) {
      case "mr":
        return `${firstName} ji sathi WhatsApp sandesh tayar.`;
      case "ta":
        return `${firstName} ji ku WhatsApp seidhi thayaar.`;
      case "bn":
        return `${firstName} ji-er jonno WhatsApp barta prostut.`;
      case "gu":
        return `${firstName} ji mate WhatsApp sandesh taiyaar.`;
      default:
        return `${firstName} ji ka WhatsApp sandesh taiyaar hai.`;
    }
  },

  disambiguateShort(nameA: string, nameB: string): string {
    const a = nameA.split(" ")[0] || nameA;
    const b = nameB.split(" ")[0] || nameB;
    return `${a} ya ${b}?`;
  },

  unknownCustomer(lang: LanguageCode, name: string): string {
    switch (lang) {
      case "mr":
        return `Navin grahak ${name}? Save karu ka?`;
      case "ta":
        return `Pudhiya peyar ${name}? Save seyyava?`;
      case "bn":
        return `Notun grahok ${name}? Save korbo?`;
      case "gu":
        return `Nava grahak ${name}? Save karu?`;
      default:
        return `Naya customer ${name}? Naam save kar loon?`;
    }
  },

  askWhichCustomerForAmount(amount: number): string {
    return `Aapne ${amount} kaha, kis customer ke?`;
  },

  askAmountForCustomer(customer: string): string {
    return `${customer} ke kitne rupaye likhoon?`;
  },

  lowConfidenceAmount(optA: number, optB: number): string {
    return `Maaf kijiye, ${optA} ya ${optB}?`;
  },

  cancelledAskCorrect(lang: LanguageCode): string {
    switch (lang) {
      case "mr":
        return "Radda kele. Sahi rakam bola.";
      case "ta":
        return "Neekki vitten. Sariyana thogai sollungal.";
      case "bn":
        return "Batil korlam. Thik taka bolun.";
      case "gu":
        return "Radd karyu. Sachi rakam bolo.";
      default:
        return "Hata diya. Sahi rakam boliye.";
    }
  },

  undoDone(lang: LanguageCode, customer: string, restoredBal: number): string {
    const first = customer.split(" ")[0] || customer;
    switch (lang) {
      case "mr":
        return `Undo zale. ${first} che aata ${restoredBal} baaki.`;
      case "ta":
        return `Undo aanadhu. ${first} ippo ${restoredBal} baaki.`;
      case "bn":
        return `Undo holo. ${first}-er ekhon ${restoredBal} baki.`;
      case "gu":
        return `Undo thayu. ${first} na have ${restoredBal} baaki.`;
      default:
        return `Hata diya. ${first} ka balance ab ${restoredBal} hai.`;
    }
  },

  undoEmpty(): string {
    return "Hatane ke liye koi pichli entry nahi hai.";
  },

  emptySilence(): string {
    return "Dobara boliye?";
  },

  specificClarify(heard: string): string {
    const snippet = heard.length > 26 ? `${heard.slice(0, 26)}...` : heard;
    return `Suna "${snippet}" — udhaar likhoon ya baaki bataoon?`;
  },
};
