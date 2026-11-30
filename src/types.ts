export type LanguageCode = "hi" | "hinglish" | "mr" | "ta" | "bn" | "gu";

export type AgentState = "idle" | "listening" | "thinking" | "speaking";

export type UtteranceIntent =
  | "greeting"
  | "set_shopkeeper_name"
  | "add_udhaar"
  | "record_payment"
  | "check_balance"
  | "daily_summary"
  | "correct_last"
  | "undo"
  | "remind"
  | "add_customer"
  | "set_language"
  | "query_history"
  | "reset_khata"
  | "smalltalk"
  | "clarify";

// ─── Dexie IndexedDB Table Records ──────────────────────────────────────────

export interface CustomerRecord {
  id: string;
  name: string;
  aliases: string[];
  phone: string;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  customerId: string;
  type: "udhaar" | "payment";
  items: string[];
  amount: number;
  createdAt: string;
  chatId: string;
  voided: boolean;
}

export interface ChatRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageSummaryCard {
  kind:
    | "confirmation"
    | "new_customer"
    | "reset_confirm"
    | "saved"
    | "balance"
    | "summary"
    | "history"
    | "reminder"
    | "undo";
  title: string;
  customerName?: string;
  amount?: number;
  previousBalance?: number;
  newBalance?: number;
  items?: string;
  entryType?: "udhaar" | "payment";
  highAmountWords?: string;
  reminderText?: string;
  shopName?: string;
  summaryRows?: Array<{ name: string; balance: number }>;
  historyRows?: Array<{
    customerName?: string;
    items: string;
    amount: number;
    type: "udhaar" | "payment";
    timeLabel: string;
  }>;
  pendingId?: string;
}

export interface MessageRecord {
  id: string;
  chatId: string;
  role: "shopkeeper" | "munshi";
  text: string;
  intent?: UtteranceIntent;
  debugTiming?: string;
  card?: MessageSummaryCard;
  createdAt: string;
}

export interface SettingsRecord {
  id: "default";
  shopName: string;
  shopkeeperName: string;
  language: LanguageCode;
  voiceName: string;
  quickMode: boolean;
  earphoneMode: boolean;
}

// ─── Computed UI Models ─────────────────────────────────────────────────────

export interface Customer extends CustomerRecord {
  balance: number;
  totalUdhaar: number;
  totalPaid: number;
  txCount: number;
  lastUpdated: string;
}

export interface LedgerTransaction {
  id: string;
  customerId: string;
  customerName: string;
  type: "udhaar" | "payment";
  items: string;
  itemsList: string[];
  amount: number;
  previousBalance: number;
  newBalance: number;
  createdAt: string;
  timeLabel: string;
  dateLabel: string;
  relativeDay: string;
  chatId: string;
  voided: boolean;
}

export interface UndoRecord {
  transactionId: string;
  customerId: string;
  previousBalance: number;
  createdCustomer?: boolean;
  customerName: string;
  amount: number;
  type: "udhaar" | "payment";
}

export interface ChatMessage {
  id: string;
  chatId: string;
  sender: "shopkeeper" | "munshi";
  text: string;
  intent?: UtteranceIntent;
  time: string;
  createdAt: string;
  debugTiming?: string;
  card?: MessageSummaryCard;
}

export interface ParsedUtterance {
  intent: UtteranceIntent;
  customer: string;
  items: string[];
  amount: number;
  confidence: number;
  language: LanguageCode;
  reply_text: string;
  needs_confirmation: boolean;
  shopkeeper_name?: string;
  matched_customer_ids: string[];
  spoken_alias?: string;
  unclear_amount_options: number[];
  language_choice?: LanguageCode | "";
  isConfirmation?: boolean;
  isDenial?: boolean;
  source?: "local" | "gemini";
  latencyMs?: number;
}

export interface PendingState {
  id: string;
  kind:
    | "confirm_entry"
    | "disambiguate_customer"
    | "new_customer"
    | "missing_amount"
    | "missing_customer"
    | "confirm_reset";
  action:
    | "add_udhaar"
    | "record_payment"
    | "check_balance"
    | "remind"
    | "query_history"
    | "reset_khata";
  customerId?: string;
  customerName: string;
  spokenAlias?: string;
  items: string;
  amount: number;
  previousBalance: number;
  newBalance: number;
  candidateCustomerIds?: string[];
  unclearAmountOptions?: number[];
}
