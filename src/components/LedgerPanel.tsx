import React, { useState } from "react";
import { Download, RotateCcw, Trash2 } from "lucide-react";
import type { Customer, LedgerTransaction, UndoRecord } from "../types";
import { formatINR } from "../parser/indianNumbers";
import { exportFullLedgerCsv } from "../lib/csvExport";

interface LedgerPanelProps {
  shopName: string;
  shopkeeperName: string;
  quickMode: boolean;
  customers: Customer[];
  transactions: LedgerTransaction[];
  allTransactions: LedgerTransaction[];
  undoStack: UndoRecord[];
  flashedTxId: string | null;
  onSelectCustomer: (customerId: string) => void;
  onVoiceUndoTrigger: () => void;
  onRequestResetKhata: () => void;
}

export const LedgerPanel: React.FC<LedgerPanelProps> = ({
  shopName,
  shopkeeperName,
  quickMode,
  customers,
  transactions,
  allTransactions,
  undoStack,
  flashedTxId,
  onSelectCustomer,
  onVoiceUndoTrigger,
  onRequestResetKhata,
}) => {
  const [activeView, setActiveView] = useState<"ledger" | "customers">("ledger");

  const totalPending = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0);
  const todayUdhaar = transactions
    .filter((t) => t.relativeDay === "Today" && t.type === "udhaar")
    .reduce((sum, t) => sum + t.amount, 0);
  const todayJama = transactions
    .filter((t) => t.relativeDay === "Today" && t.type === "payment")
    .reduce((sum, t) => sum + t.amount, 0);

  const sortedCustomers = [...customers].sort((a, b) => b.balance - a.balance);

  return (
    <section
      aria-label="Live Udhaar Ledger"
      className="flex-1 min-w-0 bg-white border border-[#E4E2DC] rounded-2xl flex flex-col overflow-hidden h-[calc(100vh-132px)] min-h-[600px] max-h-[850px]"
    >
      {/* Top Summary Strip — 4-column unboxed tabular metrics */}
      <div className="px-5 py-4 border-b border-[#E4E2DC] shrink-0">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3.5">
          <div className="min-w-0">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#17191C] tracking-tight truncate">
              {shopkeeperName ? `${shopkeeperName} ji — ` : ""}
              {shopName}
            </h1>
            <p className="text-xs sm:text-sm text-[#5A606A] mt-0.5">
              {quickMode
                ? "Quick Mode ON: ₹500 tak turant save, badi rakam par confirmation"
                : "Confirmation Mode: har entry aapke 'Haan' ya ✓ ke baad save hoti hai"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#5A606A]">
            <span>{transactions.length} entries</span>
            <span aria-hidden="true">·</span>
            <span>Undo {undoStack.length}/5</span>
            {undoStack.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onVoiceUndoTrigger}
                  className="inline-flex items-center gap-1 text-[#0F6B4E] font-medium hover:underline whitespace-nowrap shrink-0 min-h-[32px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Undo last
                </button>
              </>
            )}
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => exportFullLedgerCsv(allTransactions)}
              className="inline-flex items-center gap-1 text-[#0F6B4E] font-medium hover:underline whitespace-nowrap shrink-0 min-h-[32px]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onRequestResetKhata}
              className="inline-flex items-center gap-1 text-[#5A606A] hover:text-[#B91C1C] font-medium hover:underline whitespace-nowrap shrink-0 min-h-[32px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset Khata
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-[#F0EEE8]">
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Kul Baaki (Total Due)</p>
            <p className="font-mono-num text-xl sm:text-2xl font-semibold text-[#B91C1C] mt-1">
              {formatINR(totalPending)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Aaj Udhaar</p>
            <p className="font-mono-num text-xl sm:text-2xl font-semibold text-[#17191C] mt-1">
              {formatINR(todayUdhaar)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Aaj Jama (Today)</p>
            <p className="font-mono-num text-xl sm:text-2xl font-semibold text-[#15803D] mt-1">
              {formatINR(todayJama)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Active Grahak</p>
            <p className="font-mono-num text-xl sm:text-2xl font-semibold text-[#17191C] mt-1">
              {customers.length}
            </p>
          </div>
        </div>
      </div>

      {/* View Switcher Bar */}
      <div className="px-5 py-2.5 bg-[#FAF9F6] border-b border-[#E4E2DC] flex items-center justify-between gap-4 shrink-0">
        <div
          role="tablist"
          aria-label="Ledger Views"
          className="inline-flex items-center gap-1 p-1 bg-[#ECEAE4] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "ledger"}
            onClick={() => setActiveView("ledger")}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              activeView === "ledger"
                ? "bg-white text-[#17191C] shadow-xs"
                : "text-[#5A606A] hover:text-[#17191C]"
            }`}
          >
            Live Ledger ({transactions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "customers"}
            onClick={() => setActiveView("customers")}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              activeView === "customers"
                ? "bg-white text-[#17191C] shadow-xs"
                : "text-[#5A606A] hover:text-[#17191C]"
            }`}
          >
            Customers ({customers.length})
          </button>
        </div>

        <p className="hidden sm:block text-xs text-[#5A606A] truncate">
          Tap any customer name for timeline & CSV export
        </p>
      </div>

      {/* Data Table Viewport */}
      <div className="flex-1 overflow-auto">
        {activeView === "ledger" ? (
          transactions.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
              <p className="font-display font-semibold text-lg text-[#17191C]">
                Abhi koi entry nahi hai
              </p>
              <p className="text-sm text-[#5A606A] mt-1 max-w-sm">
                Tap the mic button once and say "Ramesh Sharma ko 250 udhaar" to record your first entry.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#FAF9F6] border-b border-[#E4E2DC] z-10">
                <tr className="text-xs font-semibold text-[#5A606A]">
                  <th className="py-3 pl-5 pr-3">Customer</th>
                  <th className="py-3 px-3">Items</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 pl-3 pr-5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] text-[14px]">
                {transactions.map((tx) => {
                  const isFlashed = flashedTxId === tx.id;
                  const isPayment = tx.type === "payment";
                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-[#FAF9F6] transition-colors ${
                        isFlashed ? "animate-ledger-flash" : ""
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectCustomer(tx.customerId)}
                          className="font-semibold text-[#17191C] hover:text-[#0F6B4E] hover:underline text-left"
                        >
                          {tx.customerName}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-[#4B525C] max-w-[220px] truncate">
                        {tx.items}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`font-mono-num font-semibold ${
                            isPayment ? "text-[#15803D]" : "text-[#B91C1C]"
                          }`}
                        >
                          {isPayment ? "−" : "+"}
                          {formatINR(tx.amount)}
                        </span>
                        <span
                          className={`ml-1.5 text-xs font-medium ${
                            isPayment ? "text-[#15803D]" : "text-[#B91C1C]"
                          }`}
                        >
                          {isPayment ? "Jama" : "Udhaar"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#17191C] whitespace-nowrap">
                        {formatINR(tx.newBalance)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono-num text-xs text-[#5A606A] whitespace-nowrap">
                        {tx.relativeDay === "Today"
                          ? tx.timeLabel
                          : `${tx.relativeDay} · ${tx.timeLabel}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#FAF9F6] border-b border-[#E4E2DC] z-10">
              <tr className="text-xs font-semibold text-[#5A606A]">
                <th className="py-3 pl-5 pr-3">Customer Name</th>
                <th className="py-3 px-3">Last Activity</th>
                <th className="py-3 px-3 text-right">Entries</th>
                <th className="py-3 pl-3 pr-5 text-right">Current Baaki</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] text-[14px]">
              {sortedCustomers.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => onSelectCustomer(c.id)}
                  className="hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                >
                  <td className="py-3 pl-5 pr-3">
                    <div className="font-semibold text-[#17191C] hover:text-[#0F6B4E]">
                      {c.name}
                    </div>
                    {c.aliases.length > 0 && (
                      <div className="text-xs text-[#5A606A] truncate max-w-[260px]">
                        {c.aliases.join(", ")}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-[#5A606A] font-mono-num whitespace-nowrap">
                    {c.lastUpdated}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-sm text-[#4B525C]">
                    {c.txCount}
                  </td>
                  <td
                    className={`py-3 pl-3 pr-5 text-right font-mono-num font-semibold whitespace-nowrap ${
                      c.balance > 0 ? "text-[#B91C1C]" : "text-[#15803D]"
                    }`}
                  >
                    {formatINR(c.balance)}{" "}
                    <span className="font-sans text-xs font-medium">
                      {c.balance > 0 ? "Baaki" : "Clear"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
