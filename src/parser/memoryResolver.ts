import type { Customer, LedgerTransaction, MessageSummaryCard } from "../types";
import { getRelativeDayBucket } from "../db/bhaibolDb";
import { transliterateDevanagariToRoman } from "./nameMatcher";

export interface MemoryQueryResolution {
  handled: boolean;
  spokenText: string;
  card?: MessageSummaryCard;
}

/**
 * Resolves cross-chat memory queries directly against global Dexie transactions:
 * - "Ramesh ne pichli baar kitna diya tha?"
 * - "Is hafte kisne paisa diya?"
 * - "Kal maine kya likha tha?"
 * Used both as rich card builder when Gemini replies and as exact offline answer engine.
 */
export function resolveMemoryQuery(
  rawTranscript: string,
  customers: Customer[],
  activeTransactions: LedgerTransaction[],
  matchedCustomerIds: string[]
): MemoryQueryResolution {
  const roman = transliterateDevanagariToRoman(rawTranscript).toLowerCase();

  // 1. "Kal maine kya likha tha?" / Yesterday's entries
  if (/(kal maine|kal kya|kal ki|yesterday)/i.test(roman)) {
    const yesterdayRows = activeTransactions.filter(
      (t) => getRelativeDayBucket(t.createdAt) === "Yesterday"
    );

    if (yesterdayRows.length === 0) {
      return {
        handled: true,
        spokenText: "Kal koi entry nahi likhi gayi thi.",
      };
    }

    const preview = yesterdayRows
      .slice(0, 3)
      .map(
        (t) =>
          `${t.customerName.split(" ")[0]} ₹${t.amount} ${
            t.type === "payment" ? "jama" : "udhaar"
          }`
      )
      .join(", ");

    return {
      handled: true,
      spokenText: `Kal ${yesterdayRows.length} entries thi: ${preview}.`,
      card: {
        kind: "history",
        title: "Yesterday's Entries",
        customerName: "Kal ka Khata",
        historyRows: yesterdayRows.slice(0, 8).map((t) => ({
          customerName: t.customerName,
          items: `${t.customerName} · ${t.items}`,
          amount: t.amount,
          type: t.type,
          timeLabel: t.timeLabel,
        })),
      },
    };
  }

  // 2. "Is hafte kisne paisa diya?" / Payments received this week
  if (
    /(is hafte|iss hafte|this week|kisne paisa|kisne diye|kisne jama)/i.test(roman) &&
    matchedCustomerIds.length === 0
  ) {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weeklyPayments = activeTransactions.filter(
      (t) => t.type === "payment" && new Date(t.createdAt).getTime() >= sevenDaysAgo
    );

    if (weeklyPayments.length === 0) {
      return {
        handled: true,
        spokenText: "Is hafte abhi kisi ne paisa jama nahi kiya.",
      };
    }

    const total = weeklyPayments.reduce((sum, t) => sum + t.amount, 0);
    const names = weeklyPayments
      .slice(0, 4)
      .map((t) => `${t.customerName.split(" ")[0]} ₹${t.amount}`)
      .join(", ");

    return {
      handled: true,
      spokenText: `Is hafte kul ₹${total} jama hue: ${names}.`,
      card: {
        kind: "history",
        title: "This Week's Payments",
        customerName: `Kul Jama ₹${total}`,
        historyRows: weeklyPayments.slice(0, 8).map((t) => ({
          customerName: t.customerName,
          items: `${t.customerName} · ${t.relativeDay}`,
          amount: t.amount,
          type: t.type,
          timeLabel: t.timeLabel,
        })),
      },
    };
  }

  // 3. "<Customer> ne pichli baar kitna diya tha?" / Last payment by specific customer
  if (
    /(pichli baar|last time|kitna diya|kab diya)/i.test(roman) &&
    matchedCustomerIds.length === 1
  ) {
    const customer = customers.find((c) => c.id === matchedCustomerIds[0]);
    if (customer) {
      const lastPayment = activeTransactions.find(
        (t) => t.customerId === customer.id && t.type === "payment"
      );

      if (!lastPayment) {
        return {
          handled: true,
          spokenText: `${customer.name} ka koi pichla jama nahi mila. Abhi ₹${customer.balance} baaki hai.`,
          card: {
            kind: "balance",
            title: "Current Balance",
            customerName: customer.name,
            newBalance: customer.balance,
          },
        };
      }

      const dayWord =
        lastPayment.relativeDay === "Today"
          ? "aaj"
          : lastPayment.relativeDay === "Yesterday"
          ? "kal"
          : `${lastPayment.relativeDay} ko`;

      const customerRows = activeTransactions
        .filter((t) => t.customerId === customer.id)
        .slice(0, 5)
        .map((t) => ({
          items: `${t.items} (${t.relativeDay})`,
          amount: t.amount,
          type: t.type,
          timeLabel: t.timeLabel,
        }));

      return {
        handled: true,
        spokenText: `${customer.name} ne pichli baar ${dayWord} ₹${lastPayment.amount} jama kiye the.`,
        card: {
          kind: "history",
          title: "Last Payment & History",
          customerName: customer.name,
          historyRows: customerRows,
        },
      };
    }
  }

  return { handled: false, spokenText: "" };
}
