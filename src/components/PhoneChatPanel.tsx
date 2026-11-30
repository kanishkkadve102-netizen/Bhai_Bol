import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Headphones,
  Mic,
  MicOff,
  PanelLeft,
  Send,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import type {
  AgentState,
  ChatMessage,
  LanguageCode,
  PendingState,
} from "../types";
import { formatINR } from "../parser/indianNumbers";
import { LANGUAGE_META } from "../i18n/languages";

interface PhoneChatPanelProps {
  chatTitle: string;
  messages: ChatMessage[];
  agentState: AgentState;
  isListening: boolean;
  language: LanguageCode;
  shopkeeperName: string;
  stableVoiceName: string;
  quickMode: boolean;
  earphoneMode: boolean;
  interimTranscript: string;
  micLevel: number;
  micError: string | null;
  pendingState: PendingState | null;
  showBackupInput: boolean;
  muted: boolean;
  onOpenMobileSidebar: () => void;
  onToggleMute: () => void;
  onToggleListening: () => void;
  onToggleQuickMode: () => void;
  onToggleEarphoneMode: () => void;
  onReplayMessage: (text: string) => void;
  onConfirmAction: () => void;
  onCancelAction: () => void;
  onSubmitBackupText: (text: string) => void;
}

export const PhoneChatPanel: React.FC<PhoneChatPanelProps> = ({
  chatTitle,
  messages,
  agentState,
  isListening,
  language,
  shopkeeperName,
  stableVoiceName,
  quickMode,
  earphoneMode,
  interimTranscript,
  micLevel,
  micError,
  pendingState,
  showBackupInput,
  muted,
  onOpenMobileSidebar,
  onToggleMute,
  onToggleListening,
  onToggleQuickMode,
  onToggleEarphoneMode,
  onReplayMessage,
  onConfirmAction,
  onCancelAction,
  onSubmitBackupText,
}) => {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [backupText, setBackupText] = useState("");

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimTranscript, agentState, isListening]);

  const langMeta = LANGUAGE_META[language];

  const stateDisplay = (() => {
    if (agentState === "thinking") {
      return {
        label: langMeta.thinkingLabel,
        english: "Thinking",
        barClass: "bg-[#B45309] text-white",
      };
    }
    if (agentState === "speaking") {
      return {
        label: earphoneMode ? "Bol raha hoon · Barge-in ON" : langMeta.speakingLabel,
        english: "Speaking",
        barClass: "bg-[#17191C] text-white",
      };
    }
    if (isListening) {
      return {
        label: "Sun raha hoon",
        english: "Listening",
        barClass: "bg-[#0F6B4E] text-white",
      };
    }
    return {
      label: langMeta.readyLabel,
      english: "Tap mic to start",
      barClass: "bg-[#F3F1EC] text-[#3F444C]",
    };
  })();

  const handleCopyReminder = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleBackupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = backupText.trim();
    if (!cleaned) return;
    setBackupText("");
    onSubmitBackupText(cleaned);
  };

  const isBusy = agentState === "thinking";
  const ringScale = isListening ? 1 + Math.min(0.3, micLevel * 0.45) : 1;

  return (
    <section
      aria-label="BahiBol Voice Chat"
      className="flex flex-col w-full lg:w-[395px] xl:w-[405px] shrink-0 bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden h-[calc(100vh-132px)] min-h-[600px] max-h-[850px]"
    >
      {/* WhatsApp-inspired Munshi Chat Header */}
      <div className="bg-[#0F6B4E] text-white px-3.5 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open chat history"
            className="xl:hidden min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-white/95 hover:bg-white/15 transition-colors shrink-0"
          >
            <PanelLeft className="w-5 h-5" />
          </button>

          <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center font-display font-bold text-sm shrink-0">
            BB
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-sm sm:text-base leading-tight truncate">
              {chatTitle && chatTitle !== "New chat" ? chatTitle : "BahiBol Munshi"}
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-white/85 truncate mt-0.5">
              <span>{langMeta.nativeLabel}</span>
              {shopkeeperName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{shopkeeperName} ji</span>
                </>
              )}
              {stableVoiceName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{stableVoiceName}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Unmute voice" : "Mute voice"}
          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-white"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Mode Controls Strip: Quick Mode (<=₹500) + Earphone Mode (Barge-in) */}
      <div className="px-3.5 py-2 bg-[#FAF9F6] border-b border-[#E4E2DC] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleQuickMode}
          aria-pressed={quickMode}
          className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap ${
            quickMode
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : "bg-white border-[#E4E2DC] text-[#5A606A] hover:text-[#17191C]"
          }`}
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span>Quick ≤₹500: {quickMode ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleEarphoneMode}
          aria-pressed={earphoneMode}
          className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap ${
            earphoneMode
              ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]"
              : "bg-white border-[#E4E2DC] text-[#5A606A] hover:text-[#17191C]"
          }`}
        >
          <Headphones className="w-3.5 h-3.5 shrink-0" />
          <span>Earphone: {earphoneMode ? "ON" : "OFF"}</span>
        </button>
      </div>

      {/* Always-visible Listening / Thinking / Speaking State Bar */}
      <div
        role="status"
        aria-live="polite"
        className={`px-4 py-2 text-sm font-medium flex items-center justify-between border-b border-[#E4E2DC] transition-colors shrink-0 ${stateDisplay.barClass}`}
      >
        <div className="flex items-center gap-2.5">
          {isListening && agentState !== "thinking" && agentState !== "speaking" && (
            <span className="flex items-end gap-0.5 h-4" aria-hidden="true">
              <span className="w-1 h-full bg-white rounded-sm animate-wave-1" />
              <span className="w-1 h-full bg-white rounded-sm animate-wave-2" />
              <span className="w-1 h-full bg-white rounded-sm animate-wave-3" />
              <span className="w-1 h-full bg-white rounded-sm animate-wave-4" />
            </span>
          )}
          {agentState === "thinking" && (
            <span
              className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"
              aria-hidden="true"
            />
          )}
          {agentState === "speaking" && (
            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {stateDisplay.label}{" "}
            <span className="opacity-75 font-normal text-xs">({stateDisplay.english})</span>
          </span>
        </div>

        <span className="text-xs opacity-80 whitespace-nowrap shrink-0">
          {langMeta.speechLocale}
        </span>
      </div>

      {/* WhatsApp-style Conversation Feed */}
      <div className="flex-1 overflow-y-auto chat-canvas-bg px-3.5 py-4 space-y-3">
        {messages.map((msg) => {
          const isShopkeeper = msg.sender === "shopkeeper";
          const isActivePendingCard =
            Boolean(pendingState?.id) && msg.card?.pendingId === pendingState?.id;

          return (
            <div
              key={msg.id}
              className={`flex ${isShopkeeper ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
                  isShopkeeper
                    ? "bg-[#DCF8C6] text-[#17191C] rounded-tr-sm border border-[#C6E5AE]"
                    : "bg-white text-[#17191C] rounded-tl-sm border border-[#E4E2DC]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-line font-normal">{msg.text}</p>
                  {!isShopkeeper && (
                    <button
                      type="button"
                      onClick={() => onReplayMessage(msg.text)}
                      aria-label="Replay spoken reply"
                      className="min-w-[32px] min-h-[32px] -mr-1 -mt-0.5 rounded-lg flex items-center justify-center text-[#5A606A] hover:text-[#0F6B4E] hover:bg-[#F3F1EC] transition-colors shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Structured Cards inside Munshi Bubble */}
                {msg.card && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#E4E2DC] text-sm">
                    {(msg.card.kind === "confirmation" || msg.card.kind === "saved") && (
                      <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold text-[#17191C] truncate">
                            {msg.card.customerName}
                          </span>
                          <span
                            className={`font-mono-num font-semibold whitespace-nowrap ${
                              msg.card.entryType === "payment"
                                ? "text-[#15803D]"
                                : "text-[#B91C1C]"
                            }`}
                          >
                            {msg.card.entryType === "payment" ? "−" : "+"}
                            {formatINR(msg.card.amount ?? 0)}{" "}
                            <span className="font-sans text-xs font-medium">
                              {msg.card.entryType === "payment" ? "Jama" : "Udhaar"}
                            </span>
                          </span>
                        </div>

                        {msg.card.items && (
                          <p className="text-xs text-[#5A606A]">{msg.card.items}</p>
                        )}

                        {msg.card.highAmountWords && (
                          <p className="text-xs font-medium text-[#92400E] bg-[#FEF3C7] px-2.5 py-1.5 rounded-lg">
                            Badi rakam: {msg.card.highAmountWords}
                          </p>
                        )}

                        <div className="flex items-center justify-between text-xs text-[#4B525C] pt-1">
                          <span>
                            Pehle:{" "}
                            <strong className="font-mono-num">
                              {formatINR(msg.card.previousBalance ?? 0)}
                            </strong>
                          </span>
                          <span aria-hidden="true">→</span>
                          <span>
                            Naya Baaki:{" "}
                            <strong className="font-mono-num text-[#17191C]">
                              {formatINR(msg.card.newBalance ?? 0)}
                            </strong>
                          </span>
                        </div>

                        {msg.card.kind === "confirmation" && isActivePendingCard ? (
                          <div className="grid grid-cols-2 gap-2 pt-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={onConfirmAction}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0F6B4E] hover:bg-[#0B573F] text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Check className="w-4 h-4" strokeWidth={2.5} />
                              Haan (Save)
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={onCancelAction}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <X className="w-4 h-4" strokeWidth={2.5} />
                              Nahi (Cancel)
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-[#5A606A] pt-0.5">
                            {msg.card.kind === "confirmation"
                              ? "Confirmation handled"
                              : "Khate mein darj ho gaya"}
                          </p>
                        )}
                      </div>
                    )}

                    {msg.card.kind === "new_customer" && (
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold text-[#17191C]">
                            New customer: {msg.card.customerName}
                          </span>
                          {msg.card.amount ? (
                            <span className="font-mono-num font-semibold text-[#B91C1C]">
                              {formatINR(msg.card.amount)}
                            </span>
                          ) : null}
                        </div>
                        {isActivePendingCard && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={onConfirmAction}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0F6B4E] hover:bg-[#0B573F] text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Check className="w-4 h-4" strokeWidth={2.5} />
                              Save Name
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={onCancelAction}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <X className="w-4 h-4" strokeWidth={2.5} />
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {msg.card.kind === "reset_confirm" && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-[#B91C1C]">
                          Resetting restores the 15 demo customers and clears custom entries.
                        </p>
                        {isActivePendingCard ? (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={onConfirmAction}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Check className="w-4 h-4" strokeWidth={2.5} />
                              Haan, Reset
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={onCancelAction}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF9F6] hover:bg-[#ECEAE4] text-[#17191C] border border-[#D4D1C8] font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <X className="w-4 h-4" strokeWidth={2.5} />
                              Nahi (Cancel)
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-[#5A606A]">Reset request handled</p>
                        )}
                      </div>
                    )}

                    {msg.card.kind === "balance" && (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-[#17191C]">
                          {msg.card.customerName}
                        </span>
                        <span className="font-mono-num font-semibold text-base text-[#B91C1C]">
                          {formatINR(msg.card.newBalance ?? 0)}{" "}
                          <span className="font-sans text-xs font-medium">Baaki</span>
                        </span>
                      </div>
                    )}

                    {msg.card.kind === "undo" && (
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#17191C]">
                          {msg.card.customerName} · Reverted
                        </span>
                        <span className="font-mono-num font-semibold text-[#17191C]">
                          Baaki {formatINR(msg.card.newBalance ?? 0)}
                        </span>
                      </div>
                    )}

                    {msg.card.kind === "summary" && msg.card.summaryRows && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#4B525C]">
                          Top Pending Customers
                        </p>
                        <div className="divide-y divide-[#ECEAE4]">
                          {msg.card.summaryRows.map((row, idx) => (
                            <div
                              key={row.name}
                              className="flex items-center justify-between py-1 text-xs"
                            >
                              <span className="text-[#17191C] font-medium">
                                {idx + 1}. {row.name}
                              </span>
                              <span className="font-mono-num font-semibold text-[#B91C1C]">
                                {formatINR(row.balance)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.card.kind === "history" && msg.card.historyRows && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#4B525C]">
                          {msg.card.title} · {msg.card.customerName}
                        </p>
                        <div className="divide-y divide-[#ECEAE4]">
                          {msg.card.historyRows.map((row, idx) => (
                            <div
                              key={`${row.timeLabel}_${idx}`}
                              className="flex items-center justify-between gap-2 py-1 text-xs"
                            >
                              <span className="text-[#17191C] truncate">
                                {row.items} · {row.timeLabel}
                              </span>
                              <span
                                className={`font-mono-num font-semibold whitespace-nowrap ${
                                  row.type === "payment" ? "text-[#15803D]" : "text-[#B91C1C]"
                                }`}
                              >
                                {row.type === "payment" ? "−" : "+"}
                                {formatINR(row.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.card.kind === "reminder" && msg.card.reminderText && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#4B525C]">
                          <span>WhatsApp Reminder · {msg.card.shopName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyReminder(msg.id, msg.card?.reminderText || "")
                            }
                            className="inline-flex items-center gap-1 text-[#0F6B4E] font-medium hover:underline min-h-[28px] px-1"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                        <div className="bg-[#DCF8C6] border border-[#C6E5AE] rounded-xl p-2.5 text-sm text-[#17191C]">
                          {msg.card.reminderText}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#5A606A]">
                  {msg.debugTiming ? (
                    <span className="font-mono-num opacity-80">{msg.debugTiming}</span>
                  ) : (
                    <span />
                  )}
                  <span className="font-mono-num">{msg.time}</span>
                </div>
              </div>
            </div>
          );
        })}

        {/* Live interim transcription preview */}
        {isListening && interimTranscript && (
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-[#DCF8C6]/85 border border-[#0F6B4E]/30 text-sm text-[#17191C]">
              <p className="italic">{interimTranscript}</p>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Backup Text Box (appears automatically after 2 failed/unclear turns) */}
      {showBackupInput && (
        <form
          onSubmit={handleBackupSubmit}
          className="px-3.5 py-2.5 bg-[#FAF9F6] border-t border-[#E4E2DC] flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={backupText}
            onChange={(e) => setBackupText(e.target.value)}
            placeholder="Backup type: e.g. Ramesh ko 250 udhaar"
            aria-label="Backup text input"
            className="flex-1 min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4D1C8] rounded-xl text-[#17191C] placeholder:text-[#787E88] focus:outline-2 focus:outline-[#0F6B4E]"
          />
          <button
            type="submit"
            disabled={isBusy || !backupText.trim()}
            aria-label="Send backup message"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0F6B4E] hover:bg-[#0B573F] disabled:opacity-45 text-white flex items-center justify-center transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Bottom One-Tap Continuous Mic Zone */}
      <div className="bg-white border-t border-[#E4E2DC] px-4 pt-3 pb-4 flex flex-col items-center shrink-0">
        {micError && (
          <div
            role="alert"
            className="w-full text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 text-center mb-2.5 leading-snug"
          >
            {micError}
          </div>
        )}

        <div className="relative flex items-center justify-center">
          {isListening && (
            <>
              <div
                aria-hidden="true"
                className="absolute w-24 h-24 rounded-full bg-[#16A34A]/25 animate-ping pointer-events-none"
              />
              <div
                aria-hidden="true"
                style={{ transform: `scale(${ringScale})` }}
                className="absolute w-24 h-24 rounded-full border-2 border-[#16A34A]/60 pointer-events-none transition-transform duration-100"
              />
            </>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={onToggleListening}
            aria-pressed={isListening}
            aria-label={isListening ? "Stop continuous listening" : "Start continuous listening"}
            className={`relative z-10 w-20 h-20 rounded-full flex flex-col items-center justify-center select-none transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F6B4E] ${
              isListening
                ? "bg-[#15803D] hover:bg-[#166534] text-white shadow-lg shadow-[#16A34A]/30"
                : isBusy
                ? "bg-[#9CA3AF] text-white cursor-wait"
                : "bg-[#0F6B4E] hover:bg-[#0B573F] active:scale-95 text-white shadow-md shadow-[#0F6B4E]/20"
            }`}
          >
            {isListening ? (
              <Mic className="w-8 h-8" strokeWidth={2.3} />
            ) : (
              <MicOff className="w-7 h-7 opacity-90" strokeWidth={2.1} />
            )}
          </button>
        </div>

        <p className="mt-2.5 text-sm font-semibold text-[#17191C] text-center">
          {isListening ? "Sun raha hoon · Tap to stop" : langMeta.micIdleLabel}
        </p>
        <p className="mt-0.5 text-xs text-[#5A606A] text-center leading-snug max-w-[340px]">
          {isListening
            ? "Continuous listening ON · Spacebar or tap stops mic"
            : "One tap or Spacebar starts continuous listening"}
        </p>
      </div>
    </section>
  );
};
