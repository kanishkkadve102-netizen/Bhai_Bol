import Dexie, { type Table } from "dexie";
import type {
  ChatMessage,
  ChatRecord,
  Customer,
  CustomerRecord,
  LanguageCode,
  LedgerTransaction,
  MessageRecord,
  MessageSummaryCard,
  SettingsRecord,
  TransactionRecord,
  UtteranceIntent,
} from "../types";

export class BhaiBolDatabase extends Dexie {
  customers!: Table<CustomerRecord, string>;
  transactions!: Table<TransactionRecord, string>;
  chats!: Table<ChatRecord, string>;
  messages!: Table<MessageRecord, string>;
  settings!: Table<SettingsRecord, string>;

  constructor() {
    super("BhaiBolLedgerDB");
    this.version(1).stores({
      customers: "id, name, *aliases, phone, createdAt",
      transactions: "id, customerId, type, createdAt, chatId, voided",
      chats: "id, title, createdAt, updatedAt",
      messages: "id, chatId, role, createdAt",
      settings: "id",
    });
  }
}

export const db = new BhaiBolDatabase();

export const DEFAULT_SETTINGS: SettingsRecord = {
  id: "default",
  shopName: "Gupta Kirana Store",
  shopkeeperName: "",
  language: "hi",
  voiceName: "",
  quickMode: true,
  earphoneMode: false,
};

function makeDateDaysAgo(daysAgo: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function formatTimeLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function getRelativeDayBucket(iso: string): "Today" | "Yesterday" | "Earlier" {
  const now = new Date();
  const target = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return "Earlier";
}

export function formatRelativeDayLabel(iso: string): string {
  const bucket = getRelativeDayBucket(iso);
  if (bucket === "Today") return "Today";
  if (bucket === "Yesterday") return "Yesterday";
  return formatDateLabel(iso);
}

export function buildWelcomeText(shopkeeperName: string): string {
  return shopkeeperName
    ? `Namaste ${shopkeeperName} ji! Mic par ek baar tap karein aur bolein.`
    : `Namaste ji! Mic par ek baar tap karein — bolein "Ramesh ko 250 udhaar" ya "Kal maine kya likha tha?"`;
}

function createSeedPayload(): {
  customers: CustomerRecord[];
  transactions: TransactionRecord[];
  chats: ChatRecord[];
  messages: MessageRecord[];
  settings: SettingsRecord;
} {
  const createdBase = makeDateDaysAgo(14, 9, 0);

  // 15 Indian customers with Hindi + Hinglish aliases
  // Note: Rajesh Verma & Sunil Verma share surname "Verma" without a "Verma ji" alias so
  // saying "Verma ji" cleanly demonstrates one-time disambiguation + alias learning.
  const customers: CustomerRecord[] = [
    {
      id: "cust_ramesh",
      name: "Ramesh Sharma",
      aliases: ["Ramesh", "Ramu", "Sharma ji", "रमेश"],
      phone: "+91 98112 34011",
      createdAt: createdBase,
    },
    {
      id: "cust_suresh",
      name: "Suresh Sharma",
      aliases: ["Suresh", "Suresh bhai", "सुरेश"],
      phone: "+91 98112 34012",
      createdAt: createdBase,
    },
    {
      id: "cust_geeta",
      name: "Geeta Devi",
      aliases: ["Geeta bahen", "Geeta", "गीता"],
      phone: "+91 98112 34013",
      createdAt: createdBase,
    },
    {
      id: "cust_mohan",
      name: "Mohan Lal",
      aliases: ["Mohan bhai", "Mohan", "मोहन"],
      phone: "+91 98112 34014",
      createdAt: createdBase,
    },
    {
      id: "cust_fatima",
      name: "Fatima Bi",
      aliases: ["Fatima aapa", "Fatima", "फातिमा"],
      phone: "+91 98112 34015",
      createdAt: createdBase,
    },
    {
      id: "cust_rajesh",
      name: "Rajesh Verma",
      aliases: ["Rajesh", "राजेश"],
      phone: "+91 98112 34016",
      createdAt: createdBase,
    },
    {
      id: "cust_sunil",
      name: "Sunil Verma",
      aliases: ["Sunil", "सुनील"],
      phone: "+91 98112 34017",
      createdAt: createdBase,
    },
    {
      id: "cust_kamla",
      name: "Kamla Bai",
      aliases: ["Kamla", "Kamla aunty", "कमला"],
      phone: "+91 98112 34018",
      createdAt: createdBase,
    },
    {
      id: "cust_vinod",
      name: "Vinod Gupta",
      aliases: ["Vinod", "Vinod bhai", "विनोद"],
      phone: "+91 98112 34019",
      createdAt: createdBase,
    },
    {
      id: "cust_shanti",
      name: "Shanti Devi",
      aliases: ["Shanti", "Shanti aunty", "शांति"],
      phone: "+91 98112 34020",
      createdAt: createdBase,
    },
    {
      id: "cust_imran",
      name: "Imran Khan",
      aliases: ["Imran", "Imran bhai", "इमरान"],
      phone: "+91 98112 34021",
      createdAt: createdBase,
    },
    {
      id: "cust_kavita",
      name: "Kavita Joshi",
      aliases: ["Kavita", "Kavita bahen", "कविता"],
      phone: "+91 98112 34022",
      createdAt: createdBase,
    },
    {
      id: "cust_prakash",
      name: "Prakash Yadav",
      aliases: ["Prakash", "Prakash bhai", "प्रकाश"],
      phone: "+91 98112 34023",
      createdAt: createdBase,
    },
    {
      id: "cust_anita",
      name: "Anita Nair",
      aliases: ["Anita", "Anita bahen", "अनीता"],
      phone: "+91 98112 34024",
      createdAt: createdBase,
    },
    {
      id: "cust_harish",
      name: "Harish Patel",
      aliases: ["Harish", "Harish bhai", "हरीश"],
      phone: "+91 98112 34025",
      createdAt: createdBase,
    },
  ];

  const nowIso = new Date().toISOString();
  const yesterdayIso = makeDateDaysAgo(1, 17, 25);
  const earlierIso = makeDateDaysAgo(3, 11, 15);

  const chats: ChatRecord[] = [
    {
      id: "chat_today",
      title: "New chat",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "chat_yesterday",
      title: "Ramesh 200 jama aur Geeta udhaar",
      createdAt: makeDateDaysAgo(1, 10, 15),
      updatedAt: yesterdayIso,
    },
    {
      id: "chat_earlier",
      title: "Mohan Lal rashan aur Fatima jama",
      createdAt: makeDateDaysAgo(3, 10, 40),
      updatedAt: earlierIso,
    },
  ];

  // Rich, realistic multi-day transaction history across all 15 customers
  const transactions: TransactionRecord[] = [
    // Earlier this week (5-6 days ago) — establishing starting balances
    {
      id: "tx_seed_01",
      customerId: "cust_ramesh",
      type: "udhaar",
      items: ["5 kilo aata", "1 litre sarso tel"],
      amount: 650,
      createdAt: makeDateDaysAgo(5, 10, 10),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_02",
      customerId: "cust_suresh",
      type: "udhaar",
      items: ["2 kilo chawal", "masala packet"],
      amount: 420,
      createdAt: makeDateDaysAgo(5, 11, 45),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_03",
      customerId: "cust_mohan",
      type: "udhaar",
      items: ["10 kilo aata", "2 kilo dal", "ghee"],
      amount: 1450,
      createdAt: makeDateDaysAgo(4, 9, 30),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_04",
      customerId: "cust_fatima",
      type: "udhaar",
      items: ["Chai patti", "3 kilo cheeni", "doodh"],
      amount: 540,
      createdAt: makeDateDaysAgo(4, 16, 20),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_05",
      customerId: "cust_rajesh",
      type: "udhaar",
      items: ["Biscuit box", "namak", "sabun"],
      amount: 310,
      createdAt: makeDateDaysAgo(4, 18, 5),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_06",
      customerId: "cust_sunil",
      type: "udhaar",
      items: ["2 litre oil", "poha", "besan"],
      amount: 490,
      createdAt: makeDateDaysAgo(4, 19, 10),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_07",
      customerId: "cust_kamla",
      type: "udhaar",
      items: ["Aloo", "pyaz", "tamatar", "dal"],
      amount: 260,
      createdAt: makeDateDaysAgo(3, 9, 50),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_08",
      customerId: "cust_vinod",
      type: "udhaar",
      items: ["5 kilo chawal", "1 kilo cheeni"],
      amount: 580,
      createdAt: makeDateDaysAgo(3, 10, 42),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_09",
      customerId: "cust_mohan",
      type: "payment",
      items: ["Cash jama"],
      amount: 500,
      createdAt: makeDateDaysAgo(3, 11, 10),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_10",
      customerId: "cust_fatima",
      type: "payment",
      items: ["Cash jama"],
      amount: 300,
      createdAt: makeDateDaysAgo(3, 11, 15),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_11",
      customerId: "cust_shanti",
      type: "udhaar",
      items: ["Doodh", "bread", "dawai"],
      amount: 195,
      createdAt: makeDateDaysAgo(2, 11, 20),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_12",
      customerId: "cust_imran",
      type: "udhaar",
      items: ["10 kilo chawal", "masala", "oil"],
      amount: 920,
      createdAt: makeDateDaysAgo(2, 14, 15),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_13",
      customerId: "cust_kavita",
      type: "udhaar",
      items: ["Ghee", "besan", "sooji"],
      amount: 460,
      createdAt: makeDateDaysAgo(2, 16, 40),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_14",
      customerId: "cust_prakash",
      type: "udhaar",
      items: ["Cement bag", "keel"],
      amount: 840,
      createdAt: makeDateDaysAgo(2, 17, 30),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_15",
      customerId: "cust_anita",
      type: "udhaar",
      items: ["Chai patti", "doodh", "biscuit"],
      amount: 215,
      createdAt: makeDateDaysAgo(2, 18, 10),
      chatId: "chat_earlier",
      voided: false,
    },
    {
      id: "tx_seed_16",
      customerId: "cust_harish",
      type: "udhaar",
      items: ["5 kilo aata", "dal", "tel"],
      amount: 760,
      createdAt: makeDateDaysAgo(2, 19, 0),
      chatId: "chat_earlier",
      voided: false,
    },

    // Yesterday's entries — answers "Kal maine kya likha tha?" & "Ramesh ne pichli baar kitna diya tha?"
    {
      id: "tx_seed_17",
      customerId: "cust_geeta",
      type: "udhaar",
      items: ["2 kilo cheeni", "1 packet chai"],
      amount: 280,
      createdAt: makeDateDaysAgo(1, 10, 20),
      chatId: "chat_yesterday",
      voided: false,
    },
    {
      id: "tx_seed_18",
      customerId: "cust_ramesh",
      type: "payment",
      items: ["Cash jama"],
      amount: 200,
      createdAt: makeDateDaysAgo(1, 13, 15),
      chatId: "chat_yesterday",
      voided: false,
    },
    {
      id: "tx_seed_19",
      customerId: "cust_harish",
      type: "payment",
      items: ["UPI jama"],
      amount: 400,
      createdAt: makeDateDaysAgo(1, 16, 40),
      chatId: "chat_yesterday",
      voided: false,
    },
    {
      id: "tx_seed_20",
      customerId: "cust_imran",
      type: "udhaar",
      items: ["2 litre tel", "masala"],
      amount: 340,
      createdAt: makeDateDaysAgo(1, 17, 25),
      chatId: "chat_yesterday",
      voided: false,
    },

    // Today's morning entry — answers "Is hafte kisne paisa diya?" & keeps Today active
    {
      id: "tx_seed_21",
      customerId: "cust_prakash",
      type: "payment",
      items: ["Cash jama"],
      amount: 340,
      createdAt: makeDateDaysAgo(0, 9, 15),
      chatId: "chat_today",
      voided: false,
    },
  ];

  const messages: MessageRecord[] = [
    // Active Today chat
    {
      id: "msg_seed_today_1",
      chatId: "chat_today",
      role: "munshi",
      text: buildWelcomeText(""),
      intent: "greeting",
      createdAt: nowIso,
    },
    // Yesterday's chat history
    {
      id: "msg_seed_y_1",
      chatId: "chat_yesterday",
      role: "shopkeeper",
      text: "Geeta bahen ko 2 kilo cheeni aur chai packet, 280 udhaar",
      intent: "add_udhaar",
      createdAt: makeDateDaysAgo(1, 10, 19),
    },
    {
      id: "msg_seed_y_2",
      chatId: "chat_yesterday",
      role: "munshi",
      text: "Likh liya. Galat ho toh 'undo' boliye.",
      intent: "add_udhaar",
      debugTiming: "Local · 2 ms",
      card: {
        kind: "saved",
        title: "Udhaar Saved",
        customerName: "Geeta Devi",
        amount: 280,
        previousBalance: 0,
        newBalance: 280,
        items: "2 kilo cheeni, 1 packet chai",
        entryType: "udhaar",
      },
      createdAt: makeDateDaysAgo(1, 10, 20),
    },
    {
      id: "msg_seed_y_3",
      chatId: "chat_yesterday",
      role: "shopkeeper",
      text: "Ramesh ne 200 diye",
      intent: "record_payment",
      createdAt: makeDateDaysAgo(1, 13, 14),
    },
    {
      id: "msg_seed_y_4",
      chatId: "chat_yesterday",
      role: "munshi",
      text: "Likh liya. Galat ho toh 'undo' boliye.",
      intent: "record_payment",
      debugTiming: "Local · 1 ms",
      card: {
        kind: "saved",
        title: "Jama Saved",
        customerName: "Ramesh Sharma",
        amount: 200,
        previousBalance: 650,
        newBalance: 450,
        items: "Cash jama",
        entryType: "payment",
      },
      createdAt: makeDateDaysAgo(1, 13, 15),
    },
    // Earlier chat history
    {
      id: "msg_seed_e_1",
      chatId: "chat_earlier",
      role: "shopkeeper",
      text: "Mohan bhai ne 500 jama kiye",
      intent: "record_payment",
      createdAt: makeDateDaysAgo(3, 11, 9),
    },
    {
      id: "msg_seed_e_2",
      chatId: "chat_earlier",
      role: "munshi",
      text: "Likh liya ji. Mohan Lal, ab 950 baaki.",
      intent: "record_payment",
      debugTiming: "Local · 2 ms",
      card: {
        kind: "saved",
        title: "Jama Saved",
        customerName: "Mohan Lal",
        amount: 500,
        previousBalance: 1450,
        newBalance: 950,
        items: "Cash jama",
        entryType: "payment",
      },
      createdAt: makeDateDaysAgo(3, 11, 10),
    },
    {
      id: "msg_seed_e_3",
      chatId: "chat_earlier",
      role: "shopkeeper",
      text: "Fatima aapa ne 300 diye",
      intent: "record_payment",
      createdAt: makeDateDaysAgo(3, 11, 14),
    },
    {
      id: "msg_seed_e_4",
      chatId: "chat_earlier",
      role: "munshi",
      text: "Likh liya. Galat ho toh 'undo' boliye.",
      intent: "record_payment",
      debugTiming: "Local · 2 ms",
      card: {
        kind: "saved",
        title: "Jama Saved",
        customerName: "Fatima Bi",
        amount: 300,
        previousBalance: 540,
        newBalance: 240,
        items: "Cash jama",
        entryType: "payment",
      },
      createdAt: makeDateDaysAgo(3, 11, 15),
    },
  ];

  return {
    customers,
    transactions,
    chats,
    messages,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  const count = await db.customers.count();
  if (count > 0) {
    const settings = await db.settings.get("default");
    if (!settings) {
      await db.settings.put({ ...DEFAULT_SETTINGS });
    }
    const chatCount = await db.chats.count();
    if (chatCount === 0) {
      const nowIso = new Date().toISOString();
      await db.chats.put({
        id: "chat_today",
        title: "New chat",
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await db.messages.put({
        id: `msg_welcome_${Date.now()}`,
        chatId: "chat_today",
        role: "munshi",
        text: buildWelcomeText(settings?.shopkeeperName || ""),
        intent: "greeting",
        createdAt: nowIso,
      });
    }
    return;
  }

  const seed = createSeedPayload();
  await db.transaction(
    "rw",
    [db.customers, db.transactions, db.chats, db.messages, db.settings],
    async () => {
      await db.customers.bulkPut(seed.customers);
      await db.transactions.bulkPut(seed.transactions);
      await db.chats.bulkPut(seed.chats);
      await db.messages.bulkPut(seed.messages);
      await db.settings.put(seed.settings);
    }
  );
}

export async function resetDatabaseToSeed(): Promise<void> {
  const existingSettings = await db.settings.get("default");
  const preservedVoiceName = existingSettings?.voiceName || "";
  const seed = createSeedPayload();
  seed.settings.voiceName = preservedVoiceName;

  await db.transaction(
    "rw",
    [db.customers, db.transactions, db.chats, db.messages, db.settings],
    async () => {
      await db.customers.clear();
      await db.transactions.clear();
      await db.chats.clear();
      await db.messages.clear();
      await db.settings.clear();

      await db.customers.bulkPut(seed.customers);
      await db.transactions.bulkPut(seed.transactions);
      await db.chats.bulkPut(seed.chats);
      await db.messages.bulkPut(seed.messages);
      await db.settings.put(seed.settings);
    }
  );
}

/**
 * Pure ledger projection: derives exact customer balances, running balances per transaction,
 * and relative time labels from raw Dexie CustomerRecord[] & TransactionRecord[].
 */
export function computeLedgerSnapshot(
  rawCustomers: CustomerRecord[],
  rawTransactions: TransactionRecord[]
): {
  customers: Customer[];
  activeTransactions: LedgerTransaction[];
  allTransactions: LedgerTransaction[];
} {
  const custMap = new Map<string, CustomerRecord>();
  const runningBal = new Map<string, number>();
  const totalUdhaarMap = new Map<string, number>();
  const totalPaidMap = new Map<string, number>();
  const txCountMap = new Map<string, number>();
  const lastUpdatedMap = new Map<string, string>();

  for (const c of rawCustomers) {
    custMap.set(c.id, c);
    runningBal.set(c.id, 0);
    totalUdhaarMap.set(c.id, 0);
    totalPaidMap.set(c.id, 0);
    txCountMap.set(c.id, 0);
    lastUpdatedMap.set(c.id, formatRelativeDayLabel(c.createdAt));
  }

  // Chronological oldest -> newest for exact running balances
  const chrono = [...rawTransactions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const enrichedChrono: LedgerTransaction[] = [];

  for (const tx of chrono) {
    const cust = custMap.get(tx.customerId);
    const customerName = cust?.name || "Customer";
    const prevBal = runningBal.get(tx.customerId) ?? 0;
    let nextBal = prevBal;

    if (!tx.voided) {
      if (tx.type === "payment") {
        nextBal = Math.max(0, prevBal - tx.amount);
        totalPaidMap.set(tx.customerId, (totalPaidMap.get(tx.customerId) ?? 0) + tx.amount);
      } else {
        nextBal = prevBal + tx.amount;
        totalUdhaarMap.set(tx.customerId, (totalUdhaarMap.get(tx.customerId) ?? 0) + tx.amount);
      }
      runningBal.set(tx.customerId, nextBal);
      txCountMap.set(tx.customerId, (txCountMap.get(tx.customerId) ?? 0) + 1);
      const rel = formatRelativeDayLabel(tx.createdAt);
      lastUpdatedMap.set(
        tx.customerId,
        rel === "Today" ? formatTimeLabel(tx.createdAt) : rel
      );
    }

    enrichedChrono.push({
      id: tx.id,
      customerId: tx.customerId,
      customerName,
      type: tx.type,
      items: tx.items.length > 0 ? tx.items.join(", ") : tx.type === "payment" ? "Cash jama" : "Kirana samaan",
      itemsList: tx.items,
      amount: tx.amount,
      previousBalance: prevBal,
      newBalance: nextBal,
      createdAt: tx.createdAt,
      timeLabel: formatTimeLabel(tx.createdAt),
      dateLabel: formatDateLabel(tx.createdAt),
      relativeDay: formatRelativeDayLabel(tx.createdAt),
      chatId: tx.chatId,
      voided: tx.voided,
    });
  }

  // Newest first for display
  const allTransactions = [...enrichedChrono].reverse();
  const activeTransactions = allTransactions.filter((t) => !t.voided);

  const customers: Customer[] = rawCustomers.map((c) => ({
    ...c,
    balance: runningBal.get(c.id) ?? 0,
    totalUdhaar: totalUdhaarMap.get(c.id) ?? 0,
    totalPaid: totalPaidMap.get(c.id) ?? 0,
    txCount: txCountMap.get(c.id) ?? 0,
    lastUpdated: lastUpdatedMap.get(c.id) ?? "New",
  }));

  return { customers, activeTransactions, allTransactions };
}

export function mapMessageRecordToChatMessage(rec: MessageRecord): ChatMessage {
  return {
    id: rec.id,
    chatId: rec.chatId,
    sender: rec.role,
    text: rec.text,
    intent: rec.intent,
    time: formatTimeLabel(rec.createdAt),
    createdAt: rec.createdAt,
    debugTiming: rec.debugTiming,
    card: rec.card,
  };
}

// ─── CRUD Helpers ───────────────────────────────────────────────────────────

export async function getSettings(): Promise<SettingsRecord> {
  const existing = await db.settings.get("default");
  if (existing) return existing;
  await db.settings.put({ ...DEFAULT_SETTINGS });
  return { ...DEFAULT_SETTINGS };
}

export async function updateSettings(
  patch: Partial<Omit<SettingsRecord, "id">>
): Promise<SettingsRecord> {
  const current = await getSettings();
  const next: SettingsRecord = { ...current, ...patch, id: "default" };
  await db.settings.put(next);
  return next;
}

export async function createNewChat(shopkeeperName: string): Promise<{
  chat: ChatRecord;
  welcomeMessage: MessageRecord;
}> {
  const nowIso = new Date().toISOString();
  const chatId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const chat: ChatRecord = {
    id: chatId,
    title: "New chat",
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const welcomeMessage: MessageRecord = {
    id: `msg_${Date.now()}_welcome`,
    chatId,
    role: "munshi",
    text: buildWelcomeText(shopkeeperName),
    intent: "greeting",
    createdAt: nowIso,
  };
  await db.transaction("rw", [db.chats, db.messages], async () => {
    await db.chats.put(chat);
    await db.messages.put(welcomeMessage);
  });
  return { chat, welcomeMessage };
}

export async function renameChatRecord(chatId: string, newTitle: string): Promise<void> {
  const clean = newTitle.trim();
  if (!clean) return;
  await db.chats.update(chatId, { title: clean });
}

export async function deleteChatRecord(chatId: string): Promise<void> {
  await db.transaction("rw", [db.chats, db.messages], async () => {
    await db.messages.where("chatId").equals(chatId).delete();
    await db.chats.delete(chatId);
  });
}

export async function getMessagesForChat(chatId: string): Promise<ChatMessage[]> {
  const rows = await db.messages.where("chatId").equals(chatId).sortBy("createdAt");
  return rows.map(mapMessageRecordToChatMessage);
}

export async function addMessageRecord(params: {
  chatId: string;
  role: "shopkeeper" | "munshi";
  text: string;
  intent?: UtteranceIntent;
  debugTiming?: string;
  card?: MessageSummaryCard;
}): Promise<MessageRecord> {
  const nowIso = new Date().toISOString();
  const rec: MessageRecord = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    chatId: params.chatId,
    role: params.role,
    text: params.text,
    intent: params.intent,
    debugTiming: params.debugTiming,
    card: params.card,
    createdAt: nowIso,
  };
  await db.transaction("rw", [db.messages, db.chats], async () => {
    await db.messages.put(rec);
    const chat = await db.chats.get(params.chatId);
    if (chat) {
      const shouldAutoTitle =
        params.role === "shopkeeper" &&
        (chat.title === "New chat" || !chat.title.trim());
      const autoTitle = shouldAutoTitle
        ? params.text.trim().slice(0, 44) + (params.text.trim().length > 44 ? "…" : "")
        : chat.title;
      await db.chats.update(params.chatId, {
        title: autoTitle,
        updatedAt: nowIso,
      });
    }
  });
  return rec;
}

export async function addCustomerRecord(params: {
  id?: string;
  name: string;
  aliases?: string[];
  phone?: string;
}): Promise<CustomerRecord> {
  const rec: CustomerRecord = {
    id: params.id || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: params.name.trim(),
    aliases: params.aliases ?? [],
    phone: params.phone ?? "",
    createdAt: new Date().toISOString(),
  };
  await db.customers.put(rec);
  return rec;
}

export async function appendCustomerAlias(
  customerId: string,
  alias: string
): Promise<void> {
  const clean = alias.trim();
  if (!clean) return;
  const cust = await db.customers.get(customerId);
  if (!cust) return;
  const exists = cust.aliases.some((a) => a.toLowerCase() === clean.toLowerCase());
  if (exists) return;
  await db.customers.update(customerId, {
    aliases: [...cust.aliases, clean],
  });
}

export async function addTransactionRecord(params: {
  id?: string;
  customerId: string;
  type: "udhaar" | "payment";
  items: string[];
  amount: number;
  chatId: string;
}): Promise<TransactionRecord> {
  const rec: TransactionRecord = {
    id: params.id || `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    customerId: params.customerId,
    type: params.type,
    items: params.items,
    amount: params.amount,
    createdAt: new Date().toISOString(),
    chatId: params.chatId,
    voided: false,
  };
  await db.transactions.put(rec);
  return rec;
}

export async function voidTransactionRecord(transactionId: string): Promise<void> {
  await db.transactions.update(transactionId, { voided: true });
}

export async function updateTransactionAmount(
  transactionId: string,
  newAmount: number
): Promise<void> {
  await db.transactions.update(transactionId, { amount: newAmount });
}

export async function loadAllDatabaseState(): Promise<{
  customers: CustomerRecord[];
  transactions: TransactionRecord[];
  chats: ChatRecord[];
  settings: SettingsRecord;
}> {
  const [customers, transactions, chats, settings] = await Promise.all([
    db.customers.toArray(),
    db.transactions.toArray(),
    db.chats.orderBy("updatedAt").reverse().toArray(),
    getSettings(),
  ]);
  return { customers, transactions, chats, settings };
}

export type { LanguageCode };
