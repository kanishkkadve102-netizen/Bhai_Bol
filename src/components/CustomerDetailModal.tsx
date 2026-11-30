import React, { useEffect } from "react";
import { Download, Phone, X } from "lucide-react";
import type { Customer, LedgerTransaction } from "../types";
import { formatINR } from "../parser/indianNumbers";
import { exportCustomerTransactionsCsv } from "../lib/csvExport";

interface CustomerDetailModalProps {
  customer: Customer | null;
  transactions: LedgerTransaction[];
  onClose: () => void;
}

export const CustomerDetailModal: React.FC<CustomerDetailModalProps> = ({
  customer,
  transactions,
  onClose,
}) => {
  useEffect(() => {
    if (!customer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [customer, onClose]);

  if (!customer) return null;

  const customerTxs = transactions.filter((t) => t.customerId === customer.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`${customer.name} ledger detail`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden shadow-xl flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E4E2DC] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-xl text-[#17191C] truncate">
              {customer.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A606A] mt-1">
              {customer.phone && (
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Phone className="w-3.5 h-3.5 text-[#0F6B4E]" />
                  {customer.phone}
                </span>
              )}
              {customer.phone && customer.aliases.length > 0 && (
                <span aria-hidden="true">·</span>
              )}
              {customer.aliases.length > 0 && (
                <span>Aliases: {customer.aliases.join(", ")}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportCustomerTransactionsCsv(customer, customerTxs)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0F6B4E] hover:bg-[#0B573F] text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close customer detail"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#4B525C] hover:bg-[#F3F1EC] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="px-6 py-4 bg-[#FAF9F6] border-b border-[#E4E2DC] grid grid-cols-3 gap-4 shrink-0">
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Current Baaki</p>
            <p
              className={`font-mono-num text-xl font-semibold mt-0.5 ${
                customer.balance > 0 ? "text-[#B91C1C]" : "text-[#15803D]"
              }`}
            >
              {formatINR(customer.balance)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Total Udhaar</p>
            <p className="font-mono-num text-xl font-semibold text-[#17191C] mt-0.5">
              {formatINR(customer.totalUdhaar)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A606A]">Total Jama</p>
            <p className="font-mono-num text-xl font-semibold text-[#15803D] mt-0.5">
              {formatINR(customer.totalPaid)}
            </p>
          </div>
        </div>

        {/* Full Transaction Timeline */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#17191C]">
              Transaction Timeline ({customerTxs.length})
            </h3>
            <span className="text-xs text-[#5A606A]">Newest first</span>
          </div>

          {customerTxs.length === 0 ? (
            <p className="text-sm text-[#5A606A] py-8 text-center">
              Is customer ki abhi koi transaction nahi hai.
            </p>
          ) : (
            <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[#E4E2DC]">
              {customerTxs.map((tx) => {
                const isPayment = tx.type === "payment";
                return (
                  <div
                    key={tx.id}
                    className={`relative pb-3 border-b border-[#F0EEE8] last:border-b-0 ${
                      tx.voided ? "opacity-55" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-5 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                        tx.voided
                          ? "bg-[#9CA3AF]"
                          : isPayment
                          ? "bg-[#15803D]"
                          : "bg-[#B91C1C]"
                      }`}
                    />
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium text-[#17191C] ${
                            tx.voided ? "line-through" : ""
                          }`}
                        >
                          {tx.items}
                        </p>
                        <p className="text-xs text-[#5A606A] mt-0.5 font-mono-num">
                          {tx.relativeDay} · {tx.dateLabel} · {tx.timeLabel}
                          {tx.voided ? " · Undone" : ""}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono-num text-sm font-semibold ${
                            tx.voided
                              ? "text-[#6E747E] line-through"
                              : isPayment
                              ? "text-[#15803D]"
                              : "text-[#B91C1C]"
                          }`}
                        >
                          {isPayment ? "−" : "+"}
                          {formatINR(tx.amount)}{" "}
                          <span className="font-sans text-xs font-medium">
                            {isPayment ? "Jama" : "Udhaar"}
                          </span>
                        </p>
                        {!tx.voided && (
                          <p className="text-xs text-[#5A606A] font-mono-num mt-0.5">
                            Bal: {formatINR(tx.newBalance)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
