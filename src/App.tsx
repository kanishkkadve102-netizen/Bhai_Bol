import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatSidebar } from "./components/ChatSidebar";
import { CustomerDetailModal } from "./components/CustomerDetailModal";
import { LedgerPanel } from "./components/LedgerPanel";
import { PhoneChatPanel } from "./components/PhoneChatPanel";
import { VoiceSimulatorDrawer } from "./components/VoiceSimulatorDrawer";
import {
  addCustomerRecord,
  addMessageRecord,
  addTransactionRecord,
  appendCustomerAlias,
  computeLedgerSnapshot,
  createNewChat,
  DEFAULT_SETTINGS,
  deleteChatRecord,
  getMessagesForChat,
  loadAllDatabaseState,
  mapMessageRecordToChatMessage,
  renameChatRecord,
  resetDatabaseToSeed,
  seedDatabaseIfEmpty,
  updateSettings,
  updateTransactionAmount,
  voidTransactionRecord,
} from "./db/bhaibolDb";
import { useContinuousVoice } from "./hooks/useContinuousVoice";
import { MUNSHI_COPY } from "./i18n/languages";
import {
  getStableVoiceName,
  initStableVoice,
  speakStable,
  stopSpeaking,
} from "./lib/voiceSpeaker";
import { amountToFullWords, extractAmountFromText } from "./parser/indianNumbers";
import { parseUtteranceLocally } from "./parser/localParser";
import { resolveMemoryQuery } from "./parser/memoryResolver";
import { transliterateDevanagariToRoman } from "./parser/nameMatcher";
import type {
  AgentState,
  ChatMessage,
  ChatRecord,
  Customer,
  CustomerRecord,
  LanguageCode,
  LedgerTransaction,
  MessageSummaryCard,
  ParsedUtterance,
  PendingState,
  SettingsRecord,
  TransactionRecord,
  UndoRecord,
  UtteranceIntent,
} from "./types";

const GEMINI_TIMEOUT_MS = 4000;
const QUICK_MODE_MAX_AMOUNT = 500;
const HIGH_AMOUNT_THRESHOLD = 2000;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [rawCustomers, setRawCustomers] = useState<CustomerRecord[]>([]);
  const [rawTransactions, setRawTransactions] = useState<TransactionRecord[]>([]);
  const [chats, setChats] = useState<ChatRecord[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [settings, setSettings] = useState<SettingsRecord>(DEFAULT_SETTINGS);
  const [undoStack, setUndoStack] = useState<UndoRecord[]>([]);

  const [agentState, setAgentState] = useState<AgentState>("idle");
  const [pendingState, setPendingState] = useState<PendingState | null>(null);
  const [muted, setMuted] = useState(false);
  const [geminiAvailable, setGeminiAvailable] = useState<boolean | null>(null);
  const [stableVoiceName, setStableVoiceName] = useState("");
  const [flashedTxId, setFlashedTxId] = useState<string | null>(null);
  const [failedTurns, setFailedTurns] = useState(0);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"chat" | "ledger">("chat");

  // Derived ledger snapshot from Dexie tables (always global across all chats)
  const { customers, activeTransactions, allTransactions } = useMemo(
    () => computeLedgerSnapshot(rawCustomers, rawTransactions),
    [rawCustomers, rawTransactions]
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  // Refs for fresh state inside async voice callbacks
  const customersRef = useRef<Customer[]>(customers);
  const activeTxRef = useRef<LedgerTransaction[]>(activeTransactions);
  const settingsRef = useRef<SettingsRecord>(settings);
  const pendingRef = useRef<PendingState | null>(pendingState);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const activeChatIdRef = useRef<string>(activeChatId);
  const undoStackRef = useRef<UndoRecord[]>(undoStack);

  customersRef.current = customers;
  activeTxRef.current = activeTransactions;
  settingsRef.current = settings;
  pendingRef.current = pendingState;
  messagesRef.current = messages;
  activeChatIdRef.current = activeChatId;
  undoStackRef.current = undoStack;

  const refreshFromDexie = useCallback(async (preferredChatId?: string) => {
    const state = await loadAllDatabaseState();
    setRawCustomers(state.customers);
    setRawTransactions(state.transactions);
    setChats(state.chats);
    setSettings(state.settings);

    const targetChatId =
      preferredChatId && state.chats.some((c) => c.id === preferredChatId)
        ? preferredChatId
        : state.chats[0]?.id || "";

    setActiveChatId(targetChatId);
    if (targetChatId) {
      const chatMsgs = await getMessagesForChat(targetChatId);
      setMessages(chatMsgs);
    } else {
      setMessages([]);
    }
  }, []);

  // Bootstrap Dexie IndexedDB (seed 15 customers + multi-day history + chats)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await seedDatabaseIfEmpty();
        if (!active) return;
        await refreshFromDexie();
      } catch (err) {
        console.error("[BhaiBol IndexedDB bootstrap]", err);
      } finally {
        if (active) setDbReady(true);
      }
      const voiceName = await initStableVoice();
      if (active) {
        setStableVoiceName(voiceName || getStableVoiceName());
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshFromDexie]);

  // Check optional server-side GEMINI_API_KEY availability
  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : { geminiAvailable: false }))
      .then((data: { geminiAvailable?: boolean }) => {
        setGeminiAvailable(Boolean(data.geminiAvailable));
      })
      .catch(() => setGeminiAvailable(false));
  }, []);

  const persistSettings = useCallback(
    async (patch: Partial<Omit<SettingsRecord, "id">>) => {
      const updated = await updateSettings(patch);
      setSettings(updated);
      return updated;
    },
    []
  );

  const appendPersistedMessage = useCallback(
    async (params: {
      role: "shopkeeper" | "munshi";
      text: string;
      intent?: UtteranceIntent;
      debugTiming?: string;
      card?: MessageSummaryCard;
    }) => {
      let chatId = activeChatIdRef.current;
      if (!chatId) {
        const created = await createNewChat(settingsRef.current.shopkeeperName);
        chatId = created.chat.id;
        activeChatIdRef.current = chatId;
        setActiveChatId(chatId);
      }

      const rec = await addMessageRecord({
        chatId,
        role: params.role,
        text: params.text,
        intent: params.intent,
        debugTiming: params.debugTiming,
        card: params.card,
      });

      const uiMsg = mapMessageRecordToChatMessage(rec);
      setMessages((prev) => [...prev, uiMsg]);

      // Refresh chat sidebar order & auto-title
      const updatedState = await loadAllDatabaseState();
      setChats(updatedState.chats);
    },
    []
  );

  const munshiRespond = useCallback(
    async (
      spokenText: string,
      options?: {
        intent?: UtteranceIntent;
        card?: MessageSummaryCard;
        debugTiming?: string;
      }
    ) => {
      await appendPersistedMessage({
        role: "munshi",
        text: spokenText,
        intent: options?.intent,
        card: options?.card,
        debugTiming: options?.debugTiming,
      });

      if (muted) {
        setAgentState("idle");
        return;
      }

      setAgentState("speaking");
      await speakStable(
        spokenText,
        () => setAgentState("speaking"),
        () => setAgentState("idle")
      );
    },
    [appendPersistedMessage, muted]
  );

  /**
   * Speed-first hybrid NLU:
   * 1. Run local rule parser first. If confidence >= 0.85, respond instantly (zero network).
   * 2. Otherwise call Gemini Flash-Lite in ONE call with compact cross-chat memory:
   *    customer balances + last 20 global transactions + last 10 turns of current chat.
   */
  const parseHybrid = useCallback(
    async (
      transcript: string,
      currentSettings: SettingsRecord,
      currentCustomers: Customer[],
      currentTransactions: LedgerTransaction[],
      currentPending: PendingState | null
    ): Promise<ParsedUtterance> => {
      const started = performance.now();
      const localResult = parseUtteranceLocally(
        transcript,
        currentSettings.language,
        currentCustomers,
        currentPending,
        currentSettings.shopkeeperName,
        currentSettings.quickMode
      );

      // Fast local path: confidence >= 0.85 responds immediately with no network call
      if (localResult.confidence >= 0.85 || !geminiAvailable) {
        return {
          ...localResult,
          source: "local",
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
        };
      }

      // Call Gemini Flash-Lite with 4-second timeout + full global memory
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

      try {
        const recentTurns = messagesRef.current.slice(-10).map((m) => ({
          sender: m.sender,
          text: m.text,
        }));

        const last20Transactions = currentTransactions.slice(0, 20).map((t) => ({
          day: t.relativeDay,
          time: t.timeLabel,
          customerName: t.customerName,
          type: t.type,
          amount: t.amount,
          items: t.items,
        }));

        const resp = await fetch("/api/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            transcript,
            language: currentSettings.language,
            shopkeeperName: currentSettings.shopkeeperName,
            quickMode: currentSettings.quickMode,
            customers: currentCustomers.map((c) => ({
              id: c.id,
              name: c.name,
              aliases: c.aliases,
              balance: c.balance,
            })),
            lastTransactions: last20Transactions,
            recentTurns,
            pendingState: currentPending,
          }),
        });

        clearTimeout(timeoutId);
        if (!resp.ok) {
          return {
            ...localResult,
            source: "local",
            latencyMs: Math.round(performance.now() - started),
          };
        }

        const data = (await resp.json()) as Partial<ParsedUtterance> & { offline?: boolean };
        if (data.offline || !data.intent) {
          return {
            ...localResult,
            source: "local",
            latencyMs: Math.round(performance.now() - started),
          };
        }

        const items = Array.isArray(data.items)
          ? data.items.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          : localResult.items;

        return {
          intent: data.intent,
          customer: data.customer ?? localResult.customer,
          items,
          amount:
            typeof data.amount === "number" && data.amount > 0
              ? data.amount
              : localResult.amount,
          confidence:
            typeof data.confidence === "number" ? data.confidence : localResult.confidence,
          language: (data.language as LanguageCode) || currentSettings.language,
          reply_text: typeof data.reply_text === "string" ? data.reply_text.trim() : "",
          needs_confirmation: Boolean(data.needs_confirmation),
          shopkeeper_name: data.shopkeeper_name || localResult.shopkeeper_name || "",
          matched_customer_ids:
            Array.isArray(data.matched_customer_ids) && data.matched_customer_ids.length > 0
              ? data.matched_customer_ids
              : localResult.matched_customer_ids,
          spoken_alias: localResult.spoken_alias,
          unclear_amount_options: Array.isArray(data.unclear_amount_options)
            ? data.unclear_amount_options
            : localResult.unclear_amount_options,
          language_choice: data.language_choice ?? localResult.language_choice,
          isConfirmation: localResult.isConfirmation,
          isDenial: localResult.isDenial,
          source: "gemini",
          latencyMs: Math.round(performance.now() - started),
        };
      } catch {
        clearTimeout(timeoutId);
        return {
          ...localResult,
          source: "local",
          latencyMs: Math.round(performance.now() - started),
        };
      }
    },
    [geminiAvailable]
  );

  const commitEntry = useCallback(
    async (
      entry: {
        action: "add_udhaar" | "record_payment";
        customerId?: string;
        customerName: string;
        items: string;
        amount: number;
        previousBalance: number;
      },
      lang: LanguageCode,
      options: {
        isQuickSave: boolean;
        debugTiming: string;
        customReply?: string;
      }
    ) => {
      let targetCustomerId = entry.customerId;
      let createdCustomer = false;

      if (!targetCustomerId) {
        const created = await addCustomerRecord({
          name: entry.customerName,
          aliases: [entry.customerName.split(" ")[0]].filter(Boolean),
        });
        targetCustomerId = created.id;
        createdCustomer = true;
      }

      const isPayment = entry.action === "record_payment";
      const itemsList = entry.items
        ? entry.items
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [isPayment ? "Cash jama" : "Kirana samaan"];

      const newTx = await addTransactionRecord({
        customerId: targetCustomerId,
        type: isPayment ? "payment" : "udhaar",
        items: itemsList,
        amount: entry.amount,
        chatId: activeChatIdRef.current || "chat_today",
      });

      const newBalance = isPayment
        ? Math.max(0, entry.previousBalance - entry.amount)
        : entry.previousBalance + entry.amount;

      const latestState = await loadAllDatabaseState();
      setRawCustomers(latestState.customers);
      setRawTransactions(latestState.transactions);

      setUndoStack((prev) =>
        [
          {
            transactionId: newTx.id,
            customerId: targetCustomerId!,
            previousBalance: entry.previousBalance,
            createdCustomer,
            customerName: entry.customerName,
            amount: entry.amount,
            type: newTx.type,
          },
          ...prev,
        ].slice(0, 5)
      );

      setPendingState(null);
      setFailedTurns(0);
      setFlashedTxId(newTx.id);
      setTimeout(() => {
        setFlashedTxId((curr) => (curr === newTx.id ? null : curr));
      }, 2500);

      const replyText = options.isQuickSave
        ? MUNSHI_COPY.quickSaved(lang)
        : options.customReply || MUNSHI_COPY.savedEntry(lang, entry.customerName, newBalance);

      await munshiRespond(replyText, {
        intent: entry.action,
        debugTiming: options.debugTiming,
        card: {
          kind: "saved",
          title: isPayment ? "Jama Saved" : "Udhaar Saved",
          customerName: entry.customerName,
          amount: entry.amount,
          previousBalance: entry.previousBalance,
          newBalance,
          items: itemsList.join(", "),
          entryType: newTx.type,
        },
      });
    },
    [munshiRespond]
  );

  const saveOrAskConfirmation = useCallback(
    async (
      entry: {
        action: "add_udhaar" | "record_payment";
        customerId?: string;
        customerName: string;
        items: string;
        amount: number;
        previousBalance: number;
      },
      lang: LanguageCode,
      quickMode: boolean,
      debugTiming: string,
      geminiReply?: string
    ) => {
      if (quickMode && entry.amount <= QUICK_MODE_MAX_AMOUNT) {
        await commitEntry(entry, lang, {
          isQuickSave: true,
          debugTiming,
        });
        return;
      }

      const isPayment = entry.action === "record_payment";
      const newBalance = isPayment
        ? Math.max(0, entry.previousBalance - entry.amount)
        : entry.previousBalance + entry.amount;

      const pendingId = makeId("pending");
      setPendingState({
        id: pendingId,
        kind: "confirm_entry",
        action: entry.action,
        customerId: entry.customerId,
        customerName: entry.customerName,
        items: entry.items,
        amount: entry.amount,
        previousBalance: entry.previousBalance,
        newBalance,
      });

      const replyText =
        entry.amount > HIGH_AMOUNT_THRESHOLD
          ? isPayment
            ? MUNSHI_COPY.confirmPayment(lang, entry.customerName, entry.amount, newBalance)
            : MUNSHI_COPY.confirmUdhaar(lang, entry.customerName, entry.amount, newBalance)
          : geminiReply ||
            (isPayment
              ? MUNSHI_COPY.confirmPayment(lang, entry.customerName, entry.amount, newBalance)
              : MUNSHI_COPY.confirmUdhaar(lang, entry.customerName, entry.amount, newBalance));

      await munshiRespond(replyText, {
        intent: entry.action,
        debugTiming,
        card: {
          kind: "confirmation",
          title: "Confirm Entry",
          pendingId,
          customerName: entry.customerName,
          amount: entry.amount,
          previousBalance: entry.previousBalance,
          newBalance,
          items: entry.items,
          entryType: isPayment ? "payment" : "udhaar",
          highAmountWords:
            entry.amount > HIGH_AMOUNT_THRESHOLD
              ? amountToFullWords(entry.amount, lang)
              : undefined,
        },
      });
    },
    [commitEntry, munshiRespond]
  );

  const performUndo = useCallback(
    async (lang: LanguageCode, debugTiming: string) => {
      const stack = undoStackRef.current;
      if (stack.length === 0) {
        await munshiRespond(MUNSHI_COPY.undoEmpty(), { intent: "undo", debugTiming });
        return;
      }

      const [latest, ...restUndo] = stack;
      await voidTransactionRecord(latest.transactionId);

      const latestState = await loadAllDatabaseState();
      setRawCustomers(latestState.customers);
      setRawTransactions(latestState.transactions);
      setUndoStack(restUndo);

      setPendingState(null);
      setFailedTurns(0);
      await munshiRespond(
        MUNSHI_COPY.undoDone(lang, latest.customerName, latest.previousBalance),
        {
          intent: "undo",
          debugTiming,
          card: {
            kind: "undo",
            title: "Entry Reverted",
            customerName: latest.customerName,
            amount: latest.amount,
            newBalance: latest.previousBalance,
          },
        }
      );
    },
    [munshiRespond]
  );

  const executeConfirmedReset = useCallback(async () => {
    stopSpeaking();
    setPendingState(null);
    setFailedTurns(0);
    setUndoStack([]);
    setSelectedCustomerId(null);
    await resetDatabaseToSeed();
    await refreshFromDexie();
    setMobileTab("chat");
    await munshiRespond("Khata reset ho gaya. 15 demo customers wapas aa gaye.", {
      intent: "reset_khata",
      debugTiming: "IndexedDB · Reset",
    });
  }, [munshiRespond, refreshFromDexie]);

  const requestResetKhataConfirmation = useCallback(async () => {
    setMobileTab("chat");
    const pendingId = makeId("reset");
    setPendingState({
      id: pendingId,
      kind: "confirm_reset",
      action: "reset_khata",
      customerName: "",
      items: "",
      amount: 0,
      previousBalance: 0,
      newBalance: 0,
    });
    await munshiRespond(
      "Kya aap poora khata reset karna chahte hain? 'Haan' bolein ya button dabayein.",
      {
        intent: "reset_khata",
        debugTiming: "Local · Confirm",
        card: {
          kind: "reset_confirm",
          title: "Confirm Reset Khata",
          pendingId,
        },
      }
    );
  }, [munshiRespond]);

  const saveCustomerAlias = useCallback(async (customerId: string, spokenAlias?: string) => {
    const clean = spokenAlias?.trim();
    if (!clean) return;
    await appendCustomerAlias(customerId, clean);
    const latestState = await loadAllDatabaseState();
    setRawCustomers(latestState.customers);
  }, []);

  const handleUtterance = useCallback(
    async (rawTranscript: string) => {
      const currentSettings = settingsRef.current;
      const currentCustomers = customersRef.current;
      const currentActiveTxs = activeTxRef.current;
      const currentPending = pendingRef.current;
      const lang = currentSettings.language;
      const transcript = rawTranscript.trim();

      if (!transcript) {
        setFailedTurns((n) => n + 1);
        await munshiRespond(MUNSHI_COPY.emptySilence(), {
          intent: "clarify",
          debugTiming: "Local · 0 ms",
        });
        return;
      }

      await appendPersistedMessage({
        role: "shopkeeper",
        text: transcript,
      });

      setAgentState("thinking");

      const parsed = await parseHybrid(
        transcript,
        currentSettings,
        currentCustomers,
        currentActiveTxs,
        currentPending
      );
      const debugTiming = `${parsed.source === "gemini" ? "Gemini" : "Local"} · ${parsed.latencyMs ?? 1} ms`;

      if (parsed.shopkeeper_name && parsed.shopkeeper_name !== currentSettings.shopkeeperName) {
        await persistSettings({ shopkeeperName: parsed.shopkeeper_name });
      }

      const itemsDisplay = parsed.items.join(", ");

      // 1. Handle active pending states first
      if (currentPending) {
        // 1a. Confirming Reset Khata
        if (currentPending.kind === "confirm_reset") {
          if (parsed.isConfirmation) {
            await executeConfirmedReset();
            return;
          }
          if (parsed.isDenial) {
            setPendingState(null);
            await munshiRespond("Theek hai, khata reset radd kar diya.", {
              intent: "reset_khata",
              debugTiming,
            });
            return;
          }
        }

        // 1b. Confirming a pending entry (>₹500 or Quick Mode OFF)
        if (currentPending.kind === "confirm_entry") {
          if (parsed.intent === "correct_last" && parsed.amount > 0) {
            setFailedTurns(0);
            await saveOrAskConfirmation(
              {
                action:
                  currentPending.action === "record_payment"
                    ? "record_payment"
                    : "add_udhaar",
                customerId: currentPending.customerId,
                customerName: currentPending.customerName,
                items: itemsDisplay || currentPending.items,
                amount: parsed.amount,
                previousBalance: currentPending.previousBalance,
              },
              lang,
              false,
              debugTiming
            );
            return;
          }

          if (parsed.isConfirmation) {
            await commitEntry(
              {
                action:
                  currentPending.action === "record_payment"
                    ? "record_payment"
                    : "add_udhaar",
                customerId: currentPending.customerId,
                customerName: currentPending.customerName,
                items: currentPending.items,
                amount: currentPending.amount,
                previousBalance: currentPending.previousBalance,
              },
              lang,
              { isQuickSave: false, debugTiming }
            );
            return;
          }

          if (parsed.isDenial) {
            setPendingState({
              ...currentPending,
              kind: "missing_amount",
              amount: 0,
            });
            await munshiRespond(MUNSHI_COPY.cancelledAskCorrect(lang), {
              intent: "clarify",
              debugTiming,
            });
            return;
          }
        }

        // 1c. Confirming saving a new unknown customer by voice
        if (currentPending.kind === "new_customer") {
          if (parsed.isConfirmation) {
            setFailedTurns(0);
            if (currentPending.amount > 0) {
              await saveOrAskConfirmation(
                {
                  action:
                    currentPending.action === "record_payment"
                      ? "record_payment"
                      : "add_udhaar",
                  customerName: currentPending.customerName,
                  items: currentPending.items,
                  amount: currentPending.amount,
                  previousBalance: 0,
                },
                lang,
                currentSettings.quickMode,
                debugTiming
              );
            } else {
              const created = await addCustomerRecord({
                name: currentPending.customerName,
                aliases: [currentPending.customerName.split(" ")[0]].filter(Boolean),
              });
              const updated = await loadAllDatabaseState();
              setRawCustomers(updated.customers);
              setPendingState({
                ...currentPending,
                kind: "missing_amount",
                customerId: created.id,
              });
              await munshiRespond(
                MUNSHI_COPY.askAmountForCustomer(currentPending.customerName),
                { intent: "add_customer", debugTiming }
              );
            }
            return;
          }
          if (parsed.isDenial) {
            setPendingState(null);
            await munshiRespond(MUNSHI_COPY.cancelledAskCorrect(lang), {
              intent: "clarify",
              debugTiming,
            });
            return;
          }
        }

        // 1d. Disambiguating similar names ("Rajesh ya Sunil?") + saving alias in Dexie!
        if (currentPending.kind === "disambiguate_customer") {
          const romanTranscript = transliterateDevanagariToRoman(transcript).toLowerCase();
          const pickedId =
            parsed.matched_customer_ids.length === 1
              ? parsed.matched_customer_ids[0]
              : currentCustomers.find((c) =>
                  romanTranscript.includes(c.name.split(" ")[0].toLowerCase())
                )?.id;

          const resolved = currentCustomers.find((c) => c.id === pickedId);
          if (resolved) {
            setFailedTurns(0);
            await saveCustomerAlias(resolved.id, currentPending.spokenAlias);

            if (currentPending.action === "check_balance") {
              setPendingState(null);
              await munshiRespond(
                MUNSHI_COPY.balanceReply(lang, resolved.name, resolved.balance),
                {
                  intent: "check_balance",
                  debugTiming,
                  card: {
                    kind: "balance",
                    title: "Current Balance",
                    customerName: resolved.name,
                    newBalance: resolved.balance,
                  },
                }
              );
              return;
            }
            if (currentPending.action === "remind") {
              setPendingState(null);
              const reminderText = MUNSHI_COPY.reminderMessage(
                lang,
                resolved.name,
                resolved.balance,
                currentSettings.shopName
              );
              await munshiRespond(MUNSHI_COPY.reminderSpoken(lang, resolved.name), {
                intent: "remind",
                debugTiming,
                card: {
                  kind: "reminder",
                  title: "WhatsApp Reminder",
                  customerName: resolved.name,
                  reminderText,
                  shopName: currentSettings.shopName,
                },
              });
              return;
            }
            if (currentPending.action === "query_history") {
              setPendingState(null);
              const rows = currentActiveTxs
                .filter((t) => t.customerId === resolved.id)
                .slice(0, 6)
                .map((t) => ({
                  items: `${t.items} (${t.relativeDay})`,
                  amount: t.amount,
                  type: t.type,
                  timeLabel: t.timeLabel,
                }));
              await munshiRespond(MUNSHI_COPY.historyReply(lang, resolved.name, rows.length), {
                intent: "query_history",
                debugTiming,
                card: {
                  kind: "history",
                  title: "Recent History",
                  customerName: resolved.name,
                  historyRows: rows,
                },
              });
              return;
            }
            if (currentPending.amount > 0) {
              await saveOrAskConfirmation(
                {
                  action:
                    currentPending.action === "record_payment"
                      ? "record_payment"
                      : "add_udhaar",
                  customerId: resolved.id,
                  customerName: resolved.name,
                  items: currentPending.items,
                  amount: currentPending.amount,
                  previousBalance: resolved.balance,
                },
                lang,
                currentSettings.quickMode,
                debugTiming
              );
            } else {
              setPendingState({
                ...currentPending,
                kind: "missing_amount",
                customerId: resolved.id,
                customerName: resolved.name,
                previousBalance: resolved.balance,
              });
              await munshiRespond(MUNSHI_COPY.askAmountForCustomer(resolved.name), {
                intent: "clarify",
                debugTiming,
              });
            }
            return;
          }
        }

        // 1e. Answering missing amount
        if (currentPending.kind === "missing_amount") {
          const amt = parsed.amount || extractAmountFromText(transcript).amount;
          if (amt > 0) {
            setFailedTurns(0);
            await saveOrAskConfirmation(
              {
                action:
                  currentPending.action === "record_payment"
                    ? "record_payment"
                    : "add_udhaar",
                customerId: currentPending.customerId,
                customerName: currentPending.customerName,
                items: currentPending.items,
                amount: amt,
                previousBalance: currentPending.previousBalance,
              },
              lang,
              currentSettings.quickMode,
              debugTiming
            );
            return;
          }
        }

        // 1f. Answering missing customer
        if (currentPending.kind === "missing_customer") {
          if (parsed.matched_customer_ids.length === 1) {
            const cust = currentCustomers.find(
              (c) => c.id === parsed.matched_customer_ids[0]
            );
            if (cust) {
              setFailedTurns(0);
              await saveOrAskConfirmation(
                {
                  action:
                    currentPending.action === "record_payment"
                      ? "record_payment"
                      : "add_udhaar",
                  customerId: cust.id,
                  customerName: cust.name,
                  items: currentPending.items,
                  amount: currentPending.amount,
                  previousBalance: cust.balance,
                },
                lang,
                currentSettings.quickMode,
                debugTiming
              );
              return;
            }
          }
        }
      }

      // Clear stale pending prompt if user moved on to a fresh standalone command
      if (
        currentPending &&
        (parsed.intent === "daily_summary" ||
          parsed.intent === "check_balance" ||
          parsed.intent === "query_history" ||
          parsed.intent === "remind" ||
          parsed.intent === "undo" ||
          parsed.intent === "reset_khata")
      ) {
        setPendingState(null);
      }

      // 2. Spoken Reset Khata -> ask for confirmation first!
      if (parsed.intent === "reset_khata") {
        await requestResetKhataConfirmation();
        return;
      }

      // 3. Undo
      if (parsed.intent === "undo") {
        await performUndo(lang, debugTiming);
        return;
      }

      // 4. Correct last saved entry
      if (parsed.intent === "correct_last" && parsed.amount > 0) {
        const latestUndo = undoStackRef.current[0];
        if (latestUndo) {
          setFailedTurns(0);
          await updateTransactionAmount(latestUndo.transactionId, parsed.amount);
          const updated = await loadAllDatabaseState();
          setRawCustomers(updated.customers);
          setRawTransactions(updated.transactions);

          const originalTx = currentActiveTxs.find(
            (t) => t.id === latestUndo.transactionId
          );
          const newBal =
            latestUndo.type === "payment"
              ? Math.max(0, latestUndo.previousBalance - parsed.amount)
              : latestUndo.previousBalance + parsed.amount;

          setUndoStack((prev) =>
            prev.map((u, idx) => (idx === 0 ? { ...u, amount: parsed.amount } : u))
          );

          await munshiRespond(
            parsed.reply_text ||
              `Sudhaar diya. ${latestUndo.customerName}, ${parsed.amount}, ab ${newBal} baaki.`,
            {
              intent: "correct_last",
              debugTiming,
              card: {
                kind: "saved",
                title: "Entry Corrected",
                customerName: latestUndo.customerName,
                amount: parsed.amount,
                previousBalance: latestUndo.previousBalance,
                newBalance: newBal,
                items: originalTx?.items || "Updated entry",
                entryType: latestUndo.type,
              },
            }
          );
          return;
        }
      }

      // 5. Set Language
      if (parsed.intent === "set_language" && parsed.language_choice) {
        const nextLang = parsed.language_choice as LanguageCode;
        setFailedTurns(0);
        await persistSettings({ language: nextLang });
        await munshiRespond(
          parsed.reply_text || MUNSHI_COPY.languageSwitched(nextLang),
          { intent: "set_language", debugTiming }
        );
        return;
      }

      // 6. Set shopkeeper name only
      if (parsed.intent === "set_shopkeeper_name" && parsed.shopkeeper_name) {
        setFailedTurns(0);
        await munshiRespond(
          parsed.reply_text || MUNSHI_COPY.rememberedName(lang, parsed.shopkeeper_name),
          { intent: "set_shopkeeper_name", debugTiming }
        );
        return;
      }

      // 7. Greeting / Smalltalk
      if (parsed.intent === "greeting" || parsed.intent === "smalltalk") {
        setFailedTurns(0);
        const nameToUse = parsed.shopkeeper_name || currentSettings.shopkeeperName;
        await munshiRespond(
          parsed.reply_text || MUNSHI_COPY.greeting(lang, nameToUse),
          { intent: parsed.intent, debugTiming }
        );
        return;
      }

      // 8. Explicitly add new customer
      if (parsed.intent === "add_customer" && parsed.customer) {
        setFailedTurns(0);
        const exists = currentCustomers.find(
          (c) => c.name.toLowerCase() === parsed.customer.toLowerCase()
        );
        if (!exists) {
          await addCustomerRecord({
            name: parsed.customer,
            aliases: [parsed.customer.split(" ")[0]].filter(Boolean),
          });
          const updated = await loadAllDatabaseState();
          setRawCustomers(updated.customers);
        }
        await munshiRespond(
          parsed.reply_text || `${parsed.customer} khate mein jod diya.`,
          { intent: "add_customer", debugTiming }
        );
        return;
      }

      // 9. Daily Summary
      if (parsed.intent === "daily_summary") {
        setFailedTurns(0);
        const topFive = [...currentCustomers]
          .filter((c) => c.balance > 0)
          .sort((a, b) => b.balance - a.balance)
          .slice(0, 5)
          .map((c) => ({ name: c.name, balance: c.balance }));
        await munshiRespond(
          parsed.reply_text || MUNSHI_COPY.dailySummary(lang, topFive),
          {
            intent: "daily_summary",
            debugTiming,
            card: {
              kind: "summary",
              title: "Daily Pending Summary",
              summaryRows: topFive,
            },
          }
        );
        return;
      }

      // Helper: resolve customer -> exact match / disambiguate / unknown customer
      const resolveCustomer = (
        action: PendingState["action"],
        amount: number,
        items: string
      ): { status: "ok"; customer: Customer } | { status: "handled" } => {
        if (parsed.matched_customer_ids.length > 1) {
          const cA = currentCustomers.find((c) => c.id === parsed.matched_customer_ids[0]);
          const cB = currentCustomers.find((c) => c.id === parsed.matched_customer_ids[1]);
          if (cA && cB) {
            setPendingState({
              id: makeId("disambig"),
              kind: "disambiguate_customer",
              action,
              customerName: parsed.customer,
              spokenAlias: parsed.spoken_alias || parsed.customer,
              items,
              amount,
              previousBalance: 0,
              newBalance: 0,
              candidateCustomerIds: [cA.id, cB.id],
            });
            void munshiRespond(MUNSHI_COPY.disambiguateShort(cA.name, cB.name), {
              intent: "clarify",
              debugTiming,
            });
            return { status: "handled" };
          }
        }

        if (parsed.matched_customer_ids.length === 1) {
          const found = currentCustomers.find(
            (c) => c.id === parsed.matched_customer_ids[0]
          );
          if (found) return { status: "ok", customer: found };
        }

        if (parsed.customer) {
          if (action === "add_udhaar" || action === "record_payment") {
            const pendingId = makeId("newcust");
            setPendingState({
              id: pendingId,
              kind: "new_customer",
              action,
              customerName: parsed.customer,
              items,
              amount,
              previousBalance: 0,
              newBalance: amount,
            });
            void munshiRespond(MUNSHI_COPY.unknownCustomer(lang, parsed.customer), {
              intent: "add_customer",
              debugTiming,
              card: {
                kind: "new_customer",
                title: "New Customer",
                pendingId,
                customerName: parsed.customer,
                amount,
              },
            });
            return { status: "handled" };
          }
          void munshiRespond(`${parsed.customer} khate mein nahi mila.`, {
            intent: "clarify",
            debugTiming,
          });
          return { status: "handled" };
        }

        return { status: "handled" };
      };

      // 10. Check Balance
      if (parsed.intent === "check_balance") {
        setFailedTurns(0);
        if (!parsed.customer && parsed.matched_customer_ids.length === 0) {
          const topFive = [...currentCustomers]
            .filter((c) => c.balance > 0)
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 5)
            .map((c) => ({ name: c.name, balance: c.balance }));
          await munshiRespond(MUNSHI_COPY.dailySummary(lang, topFive), {
            intent: "daily_summary",
            debugTiming,
            card: {
              kind: "summary",
              title: "Daily Pending Summary",
              summaryRows: topFive,
            },
          });
          return;
        }
        const res = resolveCustomer("check_balance", 0, "");
        if (res.status === "ok") {
          await munshiRespond(
            parsed.reply_text ||
              MUNSHI_COPY.balanceReply(lang, res.customer.name, res.customer.balance),
            {
              intent: "check_balance",
              debugTiming,
              card: {
                kind: "balance",
                title: "Current Balance",
                customerName: res.customer.name,
                newBalance: res.customer.balance,
              },
            }
          );
        }
        return;
      }

      // 11. Cross-Chat Memory & Query History
      if (parsed.intent === "query_history") {
        setFailedTurns(0);
        const memoryRes = resolveMemoryQuery(
          transcript,
          currentCustomers,
          currentActiveTxs,
          parsed.matched_customer_ids
        );
        if (memoryRes.handled) {
          await munshiRespond(
            parsed.source === "gemini" && parsed.reply_text
              ? parsed.reply_text
              : memoryRes.spokenText,
            {
              intent: "query_history",
              debugTiming,
              card: memoryRes.card,
            }
          );
          return;
        }

        if (parsed.source === "gemini" && parsed.reply_text && parsed.matched_customer_ids.length === 0) {
          await munshiRespond(parsed.reply_text, {
            intent: "query_history",
            debugTiming,
          });
          return;
        }

        const res = resolveCustomer("query_history", 0, "");
        if (res.status === "ok") {
          const rows = currentActiveTxs
            .filter((t) => t.customerId === res.customer.id)
            .slice(0, 6)
            .map((t) => ({
              items: `${t.items} (${t.relativeDay})`,
              amount: t.amount,
              type: t.type,
              timeLabel: t.timeLabel,
            }));
          await munshiRespond(
            parsed.reply_text || MUNSHI_COPY.historyReply(lang, res.customer.name, rows.length),
            {
              intent: "query_history",
              debugTiming,
              card: {
                kind: "history",
                title: "Recent History",
                customerName: res.customer.name,
                historyRows: rows,
              },
            }
          );
        } else if (!parsed.customer) {
          await munshiRespond("Kis customer ki pichli entries dekhni hain?", {
            intent: "query_history",
            debugTiming,
          });
        }
        return;
      }

      // 12. Reminder
      if (parsed.intent === "remind") {
        setFailedTurns(0);
        const res = resolveCustomer("remind", 0, "");
        if (res.status === "ok") {
          const reminderText = MUNSHI_COPY.reminderMessage(
            lang,
            res.customer.name,
            res.customer.balance,
            currentSettings.shopName
          );
          await munshiRespond(
            parsed.reply_text || MUNSHI_COPY.reminderSpoken(lang, res.customer.name),
            {
              intent: "remind",
              debugTiming,
              card: {
                kind: "reminder",
                title: "WhatsApp Reminder",
                customerName: res.customer.name,
                reminderText,
                shopName: currentSettings.shopName,
              },
            }
          );
        } else if (!parsed.customer) {
          await munshiRespond("Kis customer ko reminder bhejna hai?", {
            intent: "remind",
            debugTiming,
          });
        }
        return;
      }

      // 13. Add Udhaar or Record Payment
      if (parsed.intent === "add_udhaar" || parsed.intent === "record_payment") {
        const action = parsed.intent;
        const itemsText =
          itemsDisplay || (action === "record_payment" ? "Cash jama" : "Kirana samaan");

        if (parsed.unclear_amount_options.length === 2) {
          const [optA, optB] = parsed.unclear_amount_options;
          const foundCust =
            parsed.matched_customer_ids.length === 1
              ? currentCustomers.find((c) => c.id === parsed.matched_customer_ids[0])
              : undefined;
          setPendingState({
            id: makeId("clarify_amt"),
            kind: "missing_amount",
            action,
            customerId: foundCust?.id,
            customerName: foundCust?.name || parsed.customer || "Customer",
            items: itemsText,
            amount: 0,
            previousBalance: foundCust?.balance ?? 0,
            newBalance: foundCust?.balance ?? 0,
            unclearAmountOptions: [optA, optB],
          });
          await munshiRespond(MUNSHI_COPY.lowConfidenceAmount(optA, optB), {
            intent: "clarify",
            debugTiming,
          });
          return;
        }

        if (!parsed.customer && parsed.matched_customer_ids.length === 0 && parsed.amount > 0) {
          setPendingState({
            id: makeId("missing_cust"),
            kind: "missing_customer",
            action,
            customerName: "",
            items: itemsText,
            amount: parsed.amount,
            previousBalance: 0,
            newBalance: 0,
          });
          await munshiRespond(MUNSHI_COPY.askWhichCustomerForAmount(parsed.amount), {
            intent: "clarify",
            debugTiming,
          });
          return;
        }

        const res = resolveCustomer(action, parsed.amount, itemsText);
        if (res.status === "ok") {
          setFailedTurns(0);
          if (parsed.amount <= 0) {
            setPendingState({
              id: makeId("missing_amt"),
              kind: "missing_amount",
              action,
              customerId: res.customer.id,
              customerName: res.customer.name,
              items: itemsText,
              amount: 0,
              previousBalance: res.customer.balance,
              newBalance: res.customer.balance,
            });
            await munshiRespond(MUNSHI_COPY.askAmountForCustomer(res.customer.name), {
              intent: "clarify",
              debugTiming,
            });
            return;
          }

          await saveOrAskConfirmation(
            {
              action,
              customerId: res.customer.id,
              customerName: res.customer.name,
              items: itemsText,
              amount: parsed.amount,
              previousBalance: res.customer.balance,
            },
            lang,
            currentSettings.quickMode,
            debugTiming,
            parsed.source === "gemini" ? parsed.reply_text : undefined
          );
        } else if (!parsed.customer) {
          setFailedTurns((n) => n + 1);
          await munshiRespond(MUNSHI_COPY.specificClarify(transcript), {
            intent: "clarify",
            debugTiming,
          });
        }
        return;
      }

      // 14. Clarify
      if (parsed.unclear_amount_options.length === 2) {
        const [a, b] = parsed.unclear_amount_options;
        const foundCust =
          parsed.matched_customer_ids.length === 1
            ? currentCustomers.find((c) => c.id === parsed.matched_customer_ids[0])
            : undefined;
        setPendingState({
          id: makeId("clarify_amt"),
          kind: "missing_amount",
          action: "add_udhaar",
          customerId: foundCust?.id,
          customerName: foundCust?.name || parsed.customer || "Customer",
          items: itemsDisplay || "Kirana samaan",
          amount: 0,
          previousBalance: foundCust?.balance ?? 0,
          newBalance: foundCust?.balance ?? 0,
          unclearAmountOptions: [a, b],
        });
        await munshiRespond(MUNSHI_COPY.lowConfidenceAmount(a, b), {
          intent: "clarify",
          debugTiming,
        });
        return;
      }

      if (parsed.amount > 0 && !parsed.customer) {
        setPendingState({
          id: makeId("missing_cust"),
          kind: "missing_customer",
          action: "add_udhaar",
          customerName: "",
          items: itemsDisplay || "Kirana samaan",
          amount: parsed.amount,
          previousBalance: 0,
          newBalance: 0,
        });
        await munshiRespond(
          parsed.reply_text || MUNSHI_COPY.askWhichCustomerForAmount(parsed.amount),
          { intent: "clarify", debugTiming }
        );
        return;
      }

      setFailedTurns((n) => n + 1);
      await munshiRespond(
        parsed.reply_text || MUNSHI_COPY.specificClarify(transcript),
        { intent: "clarify", debugTiming }
      );
    },
    [
      appendPersistedMessage,
      commitEntry,
      executeConfirmedReset,
      munshiRespond,
      parseHybrid,
      performUndo,
      persistSettings,
      requestResetKhataConfirmation,
      saveCustomerAlias,
      saveOrAskConfirmation,
    ]
  );

  // One-tap continuous listening engine
  const voice = useContinuousVoice({
    language: settings.language,
    isSpeaking: agentState === "speaking",
    earphoneMode: settings.earphoneMode,
    disableShortcuts: simulatorOpen || Boolean(selectedCustomerId),
    onUtteranceFinalized: (text) => {
      void handleUtterance(text);
    },
    onBargeIn: () => {
      stopSpeaking();
      setAgentState("idle");
    },
    onAutoSleep: () => {
      void appendPersistedMessage({
        role: "munshi",
        text: "3 minute shaanti ke baad mic band kar diya. Dobara sunne ke liye tap karein.",
      });
    },
  });

  const handleSimulatedSpeech = useCallback(
    async (transcript: string) => {
      if (agentState === "thinking") return;
      stopSpeaking();
      voice.clearMicError();
      setSimulatorOpen(false);
      setMobileTab("chat");
      await handleUtterance(transcript);
    },
    [agentState, handleUtterance, voice]
  );

  // ─── ChatGPT-Style Chat History Handlers (Ledger stays global!) ───────────

  const handleNewChat = useCallback(async () => {
    stopSpeaking();
    setPendingState(null);
    setFailedTurns(0);
    setAgentState("idle");
    const created = await createNewChat(settingsRef.current.shopkeeperName);
    await refreshFromDexie(created.chat.id);
    setMobileTab("chat");
  }, [refreshFromDexie]);

  const handleSelectChat = useCallback(async (chatId: string) => {
    stopSpeaking();
    setPendingState(null);
    setFailedTurns(0);
    setAgentState("idle");
    setActiveChatId(chatId);
    const msgs = await getMessagesForChat(chatId);
    setMessages(msgs);
    setMobileTab("chat");
  }, []);

  const handleRenameChat = useCallback(async (chatId: string, newTitle: string) => {
    await renameChatRecord(chatId, newTitle);
    const updated = await loadAllDatabaseState();
    setChats(updated.chats);
  }, []);

  const handleDeleteChat = useCallback(
    async (chatId: string) => {
      await deleteChatRecord(chatId);
      const state = await loadAllDatabaseState();
      if (state.chats.length === 0) {
        const created = await createNewChat(settingsRef.current.shopkeeperName);
        await refreshFromDexie(created.chat.id);
      } else if (activeChatIdRef.current === chatId) {
        await refreshFromDexie(state.chats[0].id);
      } else {
        setChats(state.chats);
      }
    },
    [refreshFromDexie]
  );

  const handleReplayMessage = (text: string) => {
    if (muted) return;
    setAgentState("speaking");
    void speakStable(
      text,
      () => setAgentState("speaking"),
      () => setAgentState("idle")
    );
  };

  if (!dbReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] text-[#17191C]">
        <p className="text-sm font-medium text-[#5A606A]">Khata load ho raha hai…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#17191C]">
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E4E2DC]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMobileTab("chat");
            }}
            className="font-display font-bold text-xl tracking-tight text-[#0F6B4E] whitespace-nowrap shrink-0"
          >
            BhaiBol
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B525C]">
            <button
              type="button"
              onClick={() => void handleNewChat()}
              className="hover:text-[#17191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              New Chat
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("chat")}
              className="hover:text-[#17191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Voice Munshi
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("ledger")}
              className="hover:text-[#17191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Live Khata
            </button>
            <button
              type="button"
              onClick={() => void requestResetKhataConfirmation()}
              className="hover:text-[#17191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Reset Khata
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSimulatorOpen(true)}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F6B4E] hover:bg-[#0B573F] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Voice Simulator
            </button>
          </div>
        </div>
      </header>

      {/* Offline Banner when GEMINI_API_KEY is unset */}
      {geminiAvailable === false && (
        <div
          role="status"
          className="bg-[#FEF3C7] border-b border-[#FDE68A] text-[#92400E] px-4 py-1.5 text-xs font-medium text-center"
        >
          Gemini key not set - offline mode
        </div>
      )}

      {/* Mobile-Only View Switcher */}
      <div className="lg:hidden px-4 pt-3">
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECEAE4] rounded-xl">
          <button
            type="button"
            onClick={() => setMobileTab("chat")}
            className={`py-2 text-sm font-semibold rounded-lg transition-colors min-h-[44px] whitespace-nowrap ${
              mobileTab === "chat"
                ? "bg-white text-[#17191C] shadow-xs"
                : "text-[#5A606A]"
            }`}
          >
            Bolkar Likho (Mic)
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("ledger")}
            className={`py-2 text-sm font-semibold rounded-lg transition-colors min-h-[44px] whitespace-nowrap ${
              mobileTab === "ledger"
                ? "bg-white text-[#17191C] shadow-xs"
                : "text-[#5A606A]"
            }`}
          >
            Live Khata ({activeTransactions.length})
          </button>
        </div>
      </div>

      {/* Main 3-Column Responsive Workspace: ChatSidebar + PhoneChatPanel + LedgerPanel */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-5 py-4 flex flex-col lg:flex-row items-stretch gap-4">
        <ChatSidebar
          chats={chats}
          activeChatId={activeChatId}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onNewChat={() => void handleNewChat()}
          onSelectChat={(id) => void handleSelectChat(id)}
          onRenameChat={(id, title) => void handleRenameChat(id, title)}
          onDeleteChat={(id) => void handleDeleteChat(id)}
        />

        <div className={`${mobileTab === "chat" ? "flex" : "hidden"} lg:flex`}>
          <PhoneChatPanel
            chatTitle={activeChat?.title || "BhaiBol Munshi"}
            messages={messages}
            agentState={agentState}
            isListening={voice.isListening}
            language={settings.language}
            shopkeeperName={settings.shopkeeperName}
            stableVoiceName={stableVoiceName}
            quickMode={settings.quickMode}
            earphoneMode={settings.earphoneMode}
            interimTranscript={voice.interimText}
            micLevel={voice.micLevel}
            micError={voice.micError}
            pendingState={pendingState}
            showBackupInput={failedTurns >= 2}
            muted={muted}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onToggleMute={() => {
              if (!muted) stopSpeaking();
              setMuted((m) => !m);
            }}
            onToggleListening={voice.toggleListening}
            onToggleQuickMode={() =>
              void persistSettings({ quickMode: !settings.quickMode })
            }
            onToggleEarphoneMode={() =>
              void persistSettings({ earphoneMode: !settings.earphoneMode })
            }
            onReplayMessage={handleReplayMessage}
            onConfirmAction={() => void handleSimulatedSpeech("Haan, sahi hai")}
            onCancelAction={() => void handleSimulatedSpeech("Nahi")}
            onSubmitBackupText={(txt) => void handleUtterance(txt)}
          />
        </div>

        <div className={`${mobileTab === "ledger" ? "flex" : "hidden"} lg:flex flex-1 min-w-0`}>
          <LedgerPanel
            shopName={settings.shopName}
            shopkeeperName={settings.shopkeeperName}
            quickMode={settings.quickMode}
            customers={customers}
            transactions={activeTransactions}
            allTransactions={allTransactions}
            undoStack={undoStack}
            flashedTxId={flashedTxId}
            onSelectCustomer={(id) => setSelectedCustomerId(id)}
            onVoiceUndoTrigger={() => void handleSimulatedSpeech("Pichli entry hatao")}
            onRequestResetKhata={() => void requestResetKhataConfirmation()}
          />
        </div>
      </main>

      {/* Customer Detail & Timeline Modal */}
      <CustomerDetailModal
        customer={selectedCustomer}
        transactions={allTransactions}
        onClose={() => setSelectedCustomerId(null)}
      />

      {/* Voice Simulator Drawer */}
      <VoiceSimulatorDrawer
        open={simulatorOpen}
        disabled={agentState === "thinking"}
        onClose={() => setSimulatorOpen(false)}
        onSimulateSpeech={(text) => void handleSimulatedSpeech(text)}
      />
    </div>
  );
}
