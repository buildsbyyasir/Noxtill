"use client";

import { useEffect, useState } from "react";
import { calculateInvoiceApi, type InvoiceInput, type InvoiceLineItem, type InvoiceParty, type InvoiceResult } from "@/lib/tools-api";
import { Plus, Trash2, Printer, Copy, Check, FileText } from "lucide-react";

export function InvoiceGeneratorWorkbench() {
  const [currency, setCurrency] = useState("USD");
  const [invoiceNumber, setInvoiceNumber] = useState("INV-2026-001");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));

  const [seller, setSeller] = useState<InvoiceParty>({
    name: "Apex Studio LLC",
    email: "billing@apexstudio.com",
    address: "100 Congress Ave, Austin, TX 78701",
    phone: "+1 (512) 555-0199",
    taxId: "US-84920192",
  });

  const [buyer, setBuyer] = useState<InvoiceParty>({
    name: "Summit Capital Group",
    email: "accounts@summitcap.com",
    address: "450 Lexington Ave, New York, NY 10017",
    phone: "+1 (212) 555-0144",
  });

  const [lines, setLines] = useState<InvoiceLineItem[]>([
    { description: "Product Strategy & Architecture Sprint", quantity: 1, unitPrice: 2800, taxPercent: 0, discountPercent: 0 },
    { description: "UI Component Library Implementation", quantity: 40, unitPrice: 75, taxPercent: 0, discountPercent: 5 },
  ]);

  const [notes, setNotes] = useState("Payment is due within 14 days of invoice date. Thank you for your partnership!");
  const [result, setResult] = useState<InvoiceResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const input: InvoiceInput = {
      currency,
      invoiceNumber,
      issueDate,
      dueDate,
      seller,
      buyer,
      lines,
      notes,
    };
    const timer = setTimeout(() => {
      calculateInvoiceApi(input).then(setResult);
    }, 350);
    return () => clearTimeout(timer);
  }, [currency, invoiceNumber, issueDate, dueDate, seller, buyer, lines, notes]);

  const addLine = () => {
    setLines([...lines, { description: "New Item / Service", quantity: 1, unitPrice: 100, taxPercent: 0, discountPercent: 0 }]);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines(lines.filter((_, i) => i !== idx));
  };

  const updateLine = (idx: number, patch: Partial<InvoiceLineItem>) => {
    setLines(lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const triggerPrint = () => {
    window.print();
  };

  const copySummary = () => {
    if (!result) return;
    const text = `Invoice #${result.invoiceNumber}
From: ${result.seller.name}
To: ${result.buyer.name}
Total Due: ${result.currency} ${result.totalAmount.toFixed(2)}
Due Date: ${result.dueDate}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[12px] border border-[#D8E2DC] bg-white">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#0C4B3B]" />
          <span className="font-semibold text-[#182420] text-sm">Invoice Editor & Live Preview</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copySummary}
            className="px-3 py-1.5 rounded-[10px] border border-[#D8E2DC] text-xs text-[#0C4B3B] hover:bg-[#FAF7F0] transition-colors inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy Summary"}
          </button>
          <button
            type="button"
            onClick={triggerPrint}
            className="px-4 py-1.5 rounded-[10px] bg-[#0C4B3B] text-white text-xs font-bold hover:bg-[#04271C] transition-colors inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Editor Form (Left 6 cols) */}
        <div className="lg:col-span-6 space-y-6">
          {/* Metadata Card */}
          <div className="rounded-[16px] border border-[#D8E2DC] bg-white p-5 space-y-4">
            <h2 className="text-[14px] font-bold text-[#182420]">Invoice Details</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2">
                <label htmlFor="inv-number" className="text-[11px] font-semibold text-[#4A5A53] block mb-1">Invoice Number</label>
                <input
                  id="inv-number"
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420] focus:outline-none focus:border-[#0C4B3B] focus:ring-[3px] focus:ring-[#0C4B3B]/15 placeholder:text-[#4A5A53]"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="inv-currency" className="text-[11px] font-semibold text-[#4A5A53] block mb-1">Currency</label>
                <select
                  id="inv-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420] focus:outline-none focus:border-[#0C4B3B] focus:ring-[3px] focus:ring-[#0C4B3B]/15 placeholder:text-[#4A5A53]"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="CAD">CAD ($)</option>
                  <option value="AUD">AUD ($)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label htmlFor="inv-issue-date" className="text-[11px] font-semibold text-[#4A5A53] block mb-1">Issue Date</label>
                <input
                  id="inv-issue-date"
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420] focus:outline-none focus:border-[#0C4B3B] focus:ring-[3px] focus:ring-[#0C4B3B]/15 placeholder:text-[#4A5A53]"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="inv-due-date" className="text-[11px] font-semibold text-[#4A5A53] block mb-1">Due Date</label>
                <input
                  id="inv-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420] focus:outline-none focus:border-[#0C4B3B] focus:ring-[3px] focus:ring-[#0C4B3B]/15 placeholder:text-[#4A5A53]"
                />
              </div>
            </div>
          </div>

          {/* Parties Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-[16px] border border-[#D8E2DC] bg-white p-4 space-y-2.5">
              <h2 className="text-[14px] font-bold text-[#182420]">Seller (From)</h2>
              <input
                type="text"
                aria-label="Business Name"
                placeholder="Business Name"
                value={seller.name}
                onChange={(e) => setSeller({ ...seller, name: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
              <input
                type="email"
                aria-label="Email Address"
                placeholder="Email Address"
                value={seller.email || ""}
                onChange={(e) => setSeller({ ...seller, email: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
              <input
                type="text"
                aria-label="Address / City"
                placeholder="Address / City"
                value={seller.address || ""}
                onChange={(e) => setSeller({ ...seller, address: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
              <input
                type="text"
                aria-label="Tax / VAT ID (optional)"
                placeholder="Tax / VAT ID (optional)"
                value={seller.taxId || ""}
                onChange={(e) => setSeller({ ...seller, taxId: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
            </div>

            <div className="rounded-[16px] border border-[#D8E2DC] bg-white p-4 space-y-2.5">
              <h2 className="text-[14px] font-bold text-[#182420]">Client (Bill To)</h2>
              <input
                type="text"
                aria-label="Client Name"
                placeholder="Client Name"
                value={buyer.name}
                onChange={(e) => setBuyer({ ...buyer, name: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
              <input
                type="email"
                aria-label="Client Email"
                placeholder="Client Email"
                value={buyer.email || ""}
                onChange={(e) => setBuyer({ ...buyer, email: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
              <input
                type="text"
                aria-label="Client Address"
                placeholder="Client Address"
                value={buyer.address || ""}
                onChange={(e) => setBuyer({ ...buyer, address: e.target.value })}
                className="w-full bg-white border border-[#D8E2DC] rounded-[10px] px-3 py-1.5 text-xs text-[#182420]"
              />
            </div>
          </div>

          {/* Line Items Card */}
          <div className="rounded-[16px] border border-[#D8E2DC] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-bold text-[#182420]">Line Items</h2>
              <button
                type="button"
                onClick={addLine}
                className="text-xs text-[#0C4B3B] hover:underline inline-flex items-center gap-1 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Line
              </button>
            </div>

            <div className="space-y-3">
              {lines.map((line, idx) => (
                <div key={idx} className="p-3 rounded-[12px] bg-white border border-[#D8E2DC] space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label="Description"
                      placeholder="Description"
                      value={line.description}
                      onChange={(e) => updateLine(idx, { description: e.target.value })}
                      className="flex-1 bg-transparent border-b border-[#D8E2DC] px-2 py-1 text-[#182420] focus:outline-none focus:border-[#0C4B3B] focus:ring-[3px] focus:ring-[#0C4B3B]/15"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="text-red-600 hover:text-red-700 p-1"
                        title="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label htmlFor={`line-${idx}-qty`} className="text-[10px] text-[#4A5A53] block">Qty</label>
                      <input
                        id={`line-${idx}-qty`}
                        type="number"
                        min="0.1"
                        step="1"
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: parseFloat(e.target.value) || 1 })}
                        className="w-full bg-transparent border-b border-[#D8E2DC] px-1 py-0.5 text-[#182420]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`line-${idx}-unit-price`} className="text-[10px] text-[#4A5A53] block">Unit Price</label>
                      <input
                        id={`line-${idx}-unit-price`}
                        type="number"
                        min="0"
                        step="1"
                        value={line.unitPrice}
                        onChange={(e) => updateLine(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-transparent border-b border-[#D8E2DC] px-1 py-0.5 text-[#182420]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`line-${idx}-disc`} className="text-[10px] text-[#4A5A53] block">Disc %</label>
                      <input
                        id={`line-${idx}-disc`}
                        type="number"
                        min="0"
                        max="100"
                        value={line.discountPercent || 0}
                        onChange={(e) => updateLine(idx, { discountPercent: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-transparent border-b border-[#D8E2DC] px-1 py-0.5 text-[#182420]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`line-${idx}-tax`} className="text-[10px] text-[#4A5A53] block">Tax %</label>
                      <input
                        id={`line-${idx}-tax`}
                        type="number"
                        min="0"
                        max="100"
                        value={line.taxPercent || 0}
                        onChange={(e) => updateLine(idx, { taxPercent: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-transparent border-b border-[#D8E2DC] px-1 py-0.5 text-[#182420]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#D8E2DC]">
              <label htmlFor="inv-notes" className="text-[11px] font-semibold text-[#4A5A53] block mb-1">
                Payment Terms & Notes
              </label>
              <textarea
                id="inv-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-white border border-[#D8E2DC] rounded-[12px] px-3 py-2 text-xs text-[#182420]"
              />
            </div>
          </div>
        </div>

        {/* Live Printable Preview (Right 6 cols) */}
        <div className="lg:col-span-6">
          <div
            id="printable-invoice"
            className="rounded-[16px] border border-[#D8E2DC] bg-white text-gray-900 p-8 shadow-[0_1px_2px_rgba(16,32,26,.04),0_10px_30px_rgba(16,32,26,.07)] space-y-6"
          >
            {/* Invoice Header */}
            <div className="flex justify-between items-start border-b border-gray-200 pb-6">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#0C4B3B]">INVOICE</h2>
                <div className="text-xs font-semibold text-gray-500 mt-1">#{invoiceNumber}</div>
              </div>
              <div className="text-right text-xs text-gray-600 space-y-1">
                <div>
                  <strong className="text-gray-900 font-semibold">{seller.name}</strong>
                </div>
                {seller.email && <div>{seller.email}</div>}
                {seller.address && <div>{seller.address}</div>}
                {seller.taxId && <div>Tax ID: {seller.taxId}</div>}
              </div>
            </div>

            {/* Bill To & Dates */}
            <div className="grid grid-cols-2 gap-6 text-xs text-gray-700">
              <div>
                <span className="font-bold text-gray-400 uppercase tracking-wider block mb-1">Billed To</span>
                <div className="font-semibold text-gray-900 text-sm">{buyer.name}</div>
                {buyer.email && <div>{buyer.email}</div>}
                {buyer.address && <div>{buyer.address}</div>}
              </div>
              <div className="text-right space-y-1">
                <div>
                  <span className="text-gray-500">Issue Date:</span>{" "}
                  <strong className="text-gray-900">{issueDate}</strong>
                </div>
                <div>
                  <span className="text-gray-500">Due Date:</span>{" "}
                  <strong className="text-gray-900">{dueDate}</strong>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="border border-gray-200 rounded-[10px] overflow-x-auto" tabIndex={0} role="region" aria-label="Invoice items">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold">
                  <tr>
                    <th className="p-3">Item Description</th>
                    <th className="p-3 text-center">Qty</th>
                    <th className="p-3 text-right">Price</th>
                    <th className="p-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {result?.lines.map((l, i) => (
                    <tr key={i} className="text-gray-800">
                      <td className="p-3 font-medium">{l.description}</td>
                      <td className="p-3 text-center">{l.quantity}</td>
                      <td className="p-3 text-right">
                        {currency} {l.unitPrice.toFixed(2)}
                      </td>
                      <td className="p-3 text-right font-semibold">
                        {currency} {l.lineTotal?.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary Totals */}
            {result && (
              <div className="flex justify-end pt-2">
                <div className="w-64 space-y-1.5 text-xs text-gray-600">
                  <div className="flex justify-between py-1">
                    <span>Subtotal:</span>
                    <span className="text-gray-900 font-medium">
                      {currency} {(result.subtotal + result.totalDiscount).toFixed(2)}
                    </span>
                  </div>
                  {result.totalDiscount > 0 && (
                    <div className="flex justify-between py-1 text-emerald-700">
                      <span>Discount Total:</span>
                      <span>
                        -{currency} {result.totalDiscount.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {result.totalTax > 0 && (
                    <div className="flex justify-between py-1">
                      <span>Tax Total:</span>
                      <span className="text-gray-900 font-medium">
                        +{currency} {result.totalTax.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between py-2 border-t border-gray-300 text-sm font-bold text-gray-900">
                    <span>Total Due:</span>
                    <span className="text-[#0C4B3B] font-black text-base">
                      {currency} {result.totalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Terms / Notes */}
            {notes && (
              <div className="border-t border-gray-200 pt-4 text-xs text-gray-500">
                <strong className="block text-gray-700 font-medium mb-1">Notes & Instructions:</strong>
                {notes}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
