import type { Customer, LedgerTransaction } from "../types";

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(filename: string, rows: Array<Array<string | number>>): void {
  const csvContent = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "customer";
}

export function exportCustomerTransactionsCsv(
  customer: Customer,
  transactions: LedgerTransaction[]
): void {
  const header = [
    "Date",
    "Time",
    "Customer",
    "Phone",
    "Type",
    "Items",
    "Amount (INR)",
    "Previous Balance (INR)",
    "New Balance (INR)",
    "Status",
  ];

  const dataRows = transactions.map((tx) => [
    tx.dateLabel,
    tx.timeLabel,
    customer.name,
    customer.phone || "",
    tx.type === "payment" ? "Jama (Payment)" : "Udhaar (Credit)",
    tx.items,
    tx.amount,
    tx.previousBalance,
    tx.newBalance,
    tx.voided ? "Voided" : "Active",
  ]);

  triggerCsvDownload(`${slugify(customer.name)}-khata.csv`, [header, ...dataRows]);
}

export function exportFullLedgerCsv(transactions: LedgerTransaction[]): void {
  const header = [
    "Date",
    "Time",
    "Customer",
    "Type",
    "Items",
    "Amount (INR)",
    "Previous Balance (INR)",
    "New Balance (INR)",
    "Status",
  ];

  const dataRows = transactions.map((tx) => [
    tx.dateLabel,
    tx.timeLabel,
    tx.customerName,
    tx.type === "payment" ? "Jama (Payment)" : "Udhaar (Credit)",
    tx.items,
    tx.amount,
    tx.previousBalance,
    tx.newBalance,
    tx.voided ? "Voided" : "Active",
  ]);

  triggerCsvDownload("bahibol-ledger.csv", [header, ...dataRows]);
}
