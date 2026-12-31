import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost, apiPut } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassButton } from "../components/GlassButton";
import { useAuth } from "../auth";
import {
  GlassTable,
  GlassTableHead,
  GlassTableRow,
  GlassTableHeader,
  GlassTableBody,
  GlassTableCell,
} from "../components/GlassTable";
import { PageHeader } from "../components/Shell";

interface SaleRow {
  receiptNo: string;
  date: string;
  dateKey: string;
  userName: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerType: string;
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: string;
  status: string;
  docType: string;
  docNumber: string;
  docDate: string;
  docDateKey: string;
  dueDate: string;
  dueDateKey: string;
  terms: string;
  taxMode: string;
  taxAmount: number;
  discountType: string;
  balanceDue: number;
  paymentStatus: string;
  voidedAt: string;
  voidedBy: string;
  voidReason: string;
  units: number;
  itemCount: number;
}

interface SaleItem {
  sku: string;
  name: string;
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  taxCode: string;
  taxAmount: number;
}

interface SaleDetail {
  receiptNo: string;
  userName: string;
  date: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerType: string;
  subtotal: number;
  discount: number;
  discountType: string;
  discountValue: number;
  total: number;
  status: string;
  docType: string;
  docNumber: string;
  docDate: string;
  dueDate: string;
  terms: string;
  taxMode: string;
  taxAmount: number;
  balanceDue: number;
  paymentStatus: string;
  paymentMethod: string;
  voidedAt: string;
  voidedBy: string;
  voidReason: string;
  items: SaleItem[];
}

interface SalesResponse {
  rows: SaleRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  summary: {
    totalCount: number;
    openCount: number;
    overdueCount: number;
    paidCount: number;
    voidedCount: number;
    balanceDueTotal: number;
    netTotal: number;
    voidedTotal: number;
  };
}

const PAGE_SIZES = [30, 50];

interface SaleDetailDialogProps {
  sale: SaleDetail;
  isAdmin: boolean;
  isLoading: boolean;
  onClose: () => void;
  onPrint: () => void;
  onEdit?: () => void;
  onVoid?: () => void;
}

function SaleDetailDialog({
  sale,
  isAdmin,
  isLoading,
  onClose,
  onPrint,
  onEdit,
  onVoid,
}: SaleDetailDialogProps) {
  const money = (v: number) =>
    v.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--overlay-scrim)",
          backdropFilter: "blur(4px)",
        }}
        onClick={onClose}
      />
      <div
        style={{
          background: "var(--surface-dialog)",
          borderRadius: "0.75rem",
          padding: "1.5rem",
          width: "min(92vw, 48rem)",
          maxHeight: "90vh",
          overflowY: "auto",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "600" }}>
            {sale.docType} — {sale.receiptNo}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.5rem", lineHeight: "1", cursor: "pointer" }}>
            ×
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Document No.</div>
            <div style={{ fontWeight: "500" }}>{sale.docNumber}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Doc Date</div>
            <div>{sale.docDate}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Due Date</div>
            <div>{sale.dueDate || "—"}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Terms</div>
            <div>{sale.terms}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Tax Mode</div>
            <div>{sale.taxMode}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Payment Method</div>
            <div>{sale.paymentMethod || "—"}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Customer</div>
            <div>{sale.customerName} ({sale.customerId})</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Total</div>
            <div style={{ fontWeight: "600" }}>{money(sale.total)}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Balance Due</div>
            <div style={{ fontWeight: "600" }}>{money(sale.balanceDue)}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Status</div>
            <div>{sale.status}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Payment</div>
            <div>{sale.paymentStatus}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-3)" }}>Serving User</div>
            <div>{sale.userName}</div>
          </div>
        </div>

        {sale.voidReason && (
          <div style={{ padding: "0.75rem", background: "var(--danger-bg)", borderRadius: "0.5rem", fontSize: "0.875rem", color: "var(--danger)", marginBottom: "1rem" }}>
            <strong>Void reason:</strong> {sale.voidReason}{" "}
            {sale.voidedBy ? ` (voided by ${sale.voidedBy})` : ""}
          </div>
        )}

        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Line Items</h3>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border)" }}>
                <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>SKU</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Name</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Description</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Qty</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Unit Price</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Line Total</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Tax Code</th>
                <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Tax Amount</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={`${sale.receiptNo}-${item.sku}`} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "0.5rem", fontWeight: "500" }}>{item.sku}</td>
                  <td style={{ padding: "0.5rem" }}>{item.name}</td>
                  <td style={{ padding: "0.5rem" }}>{item.description}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{item.qty}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{money(item.unitPrice)}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{money(item.lineTotal)}</td>
                  <td style={{ padding: "0.5rem" }}>{item.taxCode}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{money(item.taxAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "1rem" }}>
          <button onClick={onPrint} disabled={isLoading}>
            {isLoading ? "Printing…" : "Print"}
          </button>
          {isAdmin && !sale.status?.toLowerCase().includes("voided") && (
            <button
              onClick={onEdit}
              style={{ marginLeft: "0.5rem" }}
            >
              Edit
            </button>
          )}
          {isAdmin && !sale.status?.toLowerCase().includes("voided") && (
            <button
              onClick={onVoid}
              style={{ marginLeft: "0.5rem" }}
            >
              Void
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface EditSaleDialogProps {
  sale: SaleDetail;
  isAdmin: boolean;
  isLoading: boolean;
  onClose: () => void;
  onSave: (payload: {
    clientRequestId: string;
    reason: string;
    docNumber: string | null;
    docDate: string | null;
    terms: string | null;
    dueDate: string | null;
    taxMode: string | null;
    discountType: string | null;
    discountValue: number | null;
    paymentMethod: string | null;
    lines: Array<{
      sku: string;
      qty: number;
      unit_price?: number;
      description?: string;
      tax_code: string;
    }>;
  }) => Promise<void>;
}

function EditSaleDialog({
  sale,
  isAdmin,
  isLoading,
  onClose,
  onSave,
}: EditSaleDialogProps) {
  const [form, setForm] = useState({
    reason: "",
    docNumber: sale.docNumber || "",
    docDate: sale.docDate,
    terms: sale.terms,
    dueDate: sale.dueDate || "",
    taxMode: sale.taxMode,
    discountType: sale.discountType,
    discountValue: String(sale.discountValue),
    paymentMethod: sale.paymentMethod || "",
    lines: sale.items.map((item) => ({
      sku: item.sku,
      name: item.name,
      description: item.description,
      qty: item.qty,
      unitPrice: item.unitPrice,
      taxCode: item.taxCode,
    })),
  });
  const [error, setError] = useState("");

  const handleLineChange = (
    index: number,
    field: string,
    value: string | number,
  ) => {
    setForm((prev) => {
      const lines = [...prev.lines];
      lines[index] = { ...lines[index], [field]: value };
      return { ...prev, lines };
    });
  };

  const addLine = () => {
    setForm((prev) => ({
      ...prev,
      lines: [...prev.lines, { sku: "", name: "", description: "", qty: 1, unitPrice: 0, taxCode: "VAT" }],
    }));
  };

  const removeLine = (index: number) => {
    setForm((prev) => {
      const lines = [...prev.lines];
      lines.splice(index, 1);
      return { ...prev, lines };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!form.reason || form.reason.length < 3 || form.reason.length > 160) {
      setError("Reason must be 3 to 160 characters.");
      return;
    }

    for (const line of form.lines) {
      if (!line.sku) {
        setError("Every line must have a SKU.");
        return;
      }
      if (!line.qty || line.qty < 1 || line.qty > 10000) {
        setError("Quantity must be between 1 and 10,000.");
        return;
      }
    }

    const payload = {
      clientRequestId: crypto.randomUUID(),
      reason: form.reason,
      docNumber: form.docNumber || null,
      docDate: form.docDate || null,
      terms: form.terms || null,
      dueDate: form.dueDate || null,
      taxMode: form.taxMode || null,
      discountType: form.discountType || null,
      discountValue: Number(form.discountValue) || 0,
      paymentMethod: form.paymentMethod || null,
      lines: form.lines.map((line) => ({
        sku: line.sku,
        qty: line.qty,
        ...(isAdmin && line.unitPrice !== undefined ? { unit_price: line.unitPrice } : {}),
        ...(line.description ? { description: line.description } : {}),
        tax_code: line.taxCode,
      })),
    };

    try {
      await onSave(payload);
    } catch {
      // onSave already alerts
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--overlay-scrim)",
          backdropFilter: "blur(4px)",
        }}
        onClick={onClose}
      />
      <div
        style={{
          background: "var(--surface-dialog)",
          borderRadius: "0.75rem",
          padding: "1.5rem",
          width: "min(92vw, 52rem)",
          maxHeight: "90vh",
          overflowY: "auto",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "600" }}>
            Edit {sale.docType} — {sale.receiptNo}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.5rem", lineHeight: "1", cursor: "pointer" }}>
            ×
          </button>
        </div>

        {error && <div style={{ padding: "0.5rem", background: "var(--danger-bg)", borderRadius: "0.5rem", fontSize: "0.875rem", color: "var(--danger)", marginBottom: "0.75rem" }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Reason (required)</label>
              <textarea
                value={form.reason}
                onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))}
                minLength={3}
                maxLength={160}
                rows={3}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Document Number</label>
              <input
                value={form.docNumber}
                onChange={(e) => setForm((prev) => ({ ...prev, docNumber: e.target.value }))}
                maxLength={40}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.75rem", marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Doc Date</label>
              <input
                type="date"
                value={form.docDate || ""}
                onChange={(e) => setForm((prev) => ({ ...prev, docDate: e.target.value }))}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Terms</label>
              <select
                value={form.terms}
                onChange={(e) => setForm((prev) => ({ ...prev, terms: e.target.value }))}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              >
                <option value="Due on receipt">Due on receipt</option>
                <option value="Net 7">Net 7</option>
                <option value="Net 15">Net 15</option>
                <option value="Net 30">Net 30</option>
                <option value="Custom">Custom</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Due Date</label>
              <input
                type="date"
                value={form.dueDate || ""}
                onChange={(e) => setForm((prev) => ({ ...prev, dueDate: e.target.value }))}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "0.75rem", marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Tax Mode</label>
              <select
                value={form.taxMode}
                onChange={(e) => setForm((prev) => ({ ...prev, taxMode: e.target.value }))}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              >
                <option value="Non-VAT">Non-VAT</option>
                <option value="VAT">VAT 12%</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Discount Type</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm((prev) => ({ ...prev, discountType: e.target.value }))}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              >
                <option value="amount">Amount (PHP)</option>
                <option value="percent">Percent (%)</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Discount Value</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.discountValue}
                onChange={(e) => setForm((prev) => ({ ...prev, discountValue: e.target.value }))}
                style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
              />
            </div>
            {sale.docType === "Sales Receipt" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Payment Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm((prev) => ({ ...prev, paymentMethod: e.target.value }))}
                  style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
                >
                  <option value="Cash">Cash</option>
                  <option value="GCash">GCash</option>
                  <option value="Maya">Maya</option>
                  <option value="Bank transfer">Bank transfer</option>
                </select>
              </div>
            )}
          </div>

          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Line Items</h3>
          <div style={{ overflowX: "auto", marginBottom: "0.75rem" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border)" }}>
                  <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>SKU</th>
                  <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Name</th>
                  <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Description</th>
                  <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Qty</th>
                  {isAdmin && (
                    <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Unit Price</th>
                  )}
                  <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Tax Code</th>
                  <th style={{ padding: "0.5rem", color: "var(--text-3)", textAlign: "right" }}>Line Total</th>
                  <th style={{ padding: "0.5rem", color: "var(--text-3)" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {form.lines.map((line, index) => (
                  <tr key={`${index}`} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "0.5rem" }}>
                      <input
                        value={line.sku}
                        onChange={(e) => handleLineChange(index, "sku", e.target.value.toUpperCase())}
                        style={{ width: "100%", padding: "0.25rem", fontSize: "0.85rem" }}
                      />
                    </td>
                    <td style={{ padding: "0.5rem", color: "var(--text-3)" }}>{line.name}</td>
                    <td style={{ padding: "0.5rem" }}>
                      <input
                        value={line.description}
                        onChange={(e) => handleLineChange(index, "description", e.target.value)}
                        style={{ width: "100%", padding: "0.25rem", fontSize: "0.85rem" }}
                        placeholder="Defaults to product name"
                      />
                    </td>
                    <td style={{ padding: "0.5rem", textAlign: "right" }}>
                      <input
                        type="number"
                        min="1"
                        max="10000"
                        value={line.qty}
                        onChange={(e) => handleLineChange(index, "qty", Number(e.target.value) || 1)}
                        style={{ width: "100%", padding: "0.25rem", fontSize: "0.85rem" }}
                      />
                    </td>
                    {isAdmin && (
                      <td style={{ padding: "0.5rem", textAlign: "right" }}>
                        <input
                          type="number"
                          min="0.01"
                          max="1000000"
                          step="0.01"
                          value={line.unitPrice?.toFixed(2) ?? ""}
                          onChange={(e) => handleLineChange(index, "unitPrice", Number(e.target.value) || 0)}
                          style={{ width: "100%", padding: "0.25rem", fontSize: "0.85rem" }}
                          placeholder="Catalog price"
                        />
                      </td>
                    )}
                    <td style={{ padding: "0.5rem" }}>
                      <select
                        value={line.taxCode}
                        onChange={(e) => handleLineChange(index, "taxCode", e.target.value)}
                        style={{ width: "100%", padding: "0.25rem", fontSize: "0.85rem" }}
                      >
                        <option value="VAT">VAT</option>
                        <option value="Exempt">Exempt</option>
                      </select>
                    </td>
                    <td style={{ padding: "0.5rem", textAlign: "right" }}>
                      {(line.qty * (line.unitPrice ?? 0)).toFixed(2)}
                    </td>
                    <td style={{ padding: "0.5rem", textAlign: "center" }}>
                      <button
                        type="button"
                        onClick={() => removeLine(index)}
                        disabled={form.lines.length === 1}
                        style={{ padding: "0.25rem 0.5rem", fontSize: "0.8rem", cursor: form.lines.length === 1 ? "not-allowed" : "pointer" }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={addLine}
            style={{
              padding: "0.5rem 1rem",
              fontSize: "0.875rem",
              border: "1px solid var(--border)",
              borderRadius: "0.5rem",
              background: "transparent",
              cursor: "pointer",
              marginBottom: "0.75rem",
            }}
          >
            Add Line
          </button>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              style={{
                padding: "0.6rem 1rem",
                fontSize: "0.9rem",
                border: "1px solid var(--border)",
                borderRadius: "0.5rem",
                background: "var(--surface-2)",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              style={{
                padding: "0.6rem 1rem",
                fontSize: "0.9rem",
                border: "none",
                borderRadius: "0.5rem",
                background: "var(--btn-primary-bg)",
                color: "var(--text-on-accent)",
                cursor: isLoading ? "not-allowed" : "pointer",
              }}
            >
              {isLoading ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface VoidSaleDialogProps {
  sale: SaleDetail;
  isLoading: boolean;
  onClose: () => void;
  onSave: (reason: string) => Promise<void>;
}

function VoidSaleDialog({
  sale,
  isLoading,
  onClose,
  onSave,
}: VoidSaleDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--overlay-scrim)",
          backdropFilter: "blur(4px)",
        }}
        onClick={onClose}
      />
      <div
        style={{
          background: "var(--surface-dialog)",
          borderRadius: "0.75rem",
          padding: "1.5rem",
          width: "min(92vw, 28rem)",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "600" }}>
            Void {sale.docType} — {sale.receiptNo}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.5rem", lineHeight: "1", cursor: "pointer" }}>
            ×
          </button>
        </div>

        <p style={{ fontSize: "0.875rem", color: "var(--text-2)", marginBottom: "0.75rem" }}>
          Voiding will restore stock and mark this document as voided. Voided
          documents cannot be edited or voided again.
        </p>

        {sale.total && (
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)", marginBottom: "0.75rem" }}>
            Document total:{" "}
            <span style={{ fontWeight: "600" }}>
              {sale.total.toLocaleString("en-PH", {
                style: "currency",
                currency: "PHP",
              })}
            </span>
          </div>
        )}

        {error && <div style={{ padding: "0.5rem", background: "var(--danger-bg)", borderRadius: "0.5rem", fontSize: "0.875rem", color: "var(--danger)", marginBottom: "0.75rem" }}>{error}</div>}

        <form onSubmit={(e) => {
          e.preventDefault();
          if (!reason || reason.length < 3 || reason.length > 160) {
            setError("Reason must be 3 to 160 characters.");
            return;
          }
          void onSave(reason);
        }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", marginBottom: "0.75rem" }}>
            <label style={{ fontSize: "0.8rem", color: "var(--text-3)", fontWeight: "500" }}>Void reason (required)</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={3}
              maxLength={160}
              rows={4}
              style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.9rem" }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              style={{
                padding: "0.6rem 1rem",
                fontSize: "0.9rem",
                border: "1px solid var(--border)",
                borderRadius: "0.5rem",
                background: "var(--surface-2)",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              style={{
                padding: "0.6rem 1rem",
                fontSize: "0.9rem",
                border: "none",
                borderRadius: "0.5rem",
                background: "var(--btn-danger-bg)",
                color: "var(--text-on-accent)",
                cursor: isLoading ? "not-allowed" : "pointer",
              }}
            >
              {isLoading ? "Voiding…" : "Void Document"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SalesListProps {
  docTypeFilter: "all" | "Sales Receipt" | "Invoice";
  title: string;
}

export default function SalesList({ docTypeFilter, title }: SalesListProps) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [payment, setPayment] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [selectedSale, setSelectedSale] = useState<SaleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editingSale, setEditingSale] = useState<SaleDetail | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [voidSale, setVoidSale] = useState<SaleDetail | null>(null);
  const [voidLoading, setVoidLoading] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const params = new URLSearchParams();
  if (text) params.set("text", text);
  if (docTypeFilter !== "all") params.set("docType", docTypeFilter);
  if (status !== "all") params.set("status", status);
  if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);
  if (payment !== "all") params.set("payment", payment);
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));

  const queryKey = ["sales", params.toString()];

  const { data, isLoading, error, refetch } = useQuery<SalesResponse>({
    queryKey,
    queryFn: () => apiGet<SalesResponse>(`/api/sales?${params.toString()}`),
  });

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setText(e.target.value);
    setPage(1);
  }, []);

  const closeDetail = useCallback(() => {
    setSelectedSale(null);
  }, []);

  const fetchSaleDetail = useCallback(async (receiptNo: string) => {
    setDetailLoading(true);
    try {
      const detail = await apiGet<SaleDetail>(`/api/sales/${receiptNo}`);
      setSelectedSale(detail);
    } catch {
      setSelectedSale(null);
      alert("Could not load sale details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const openEditDialog = useCallback(() => {
    setEditingSale(selectedSale ?? null);
  }, [selectedSale]);

  const closeEditDialog = useCallback(() => {
    setEditingSale(null);
  }, []);

  const handleSaveEdit = async (payload: {
    clientRequestId: string;
    reason: string;
    docNumber: string | null;
    docDate: string | null;
    terms: string | null;
    dueDate: string | null;
    taxMode: string | null;
    discountType: string | null;
    discountValue: number | null;
    paymentMethod: string | null;
    lines: Array<{
      sku: string;
      qty: number;
      unit_price?: number;
      description?: string;
      tax_code: string;
    }>;
  }) => {
    if (!selectedSale) return;
    setEditLoading(true);
    try {
      await apiPut(`/api/sales/${selectedSale.receiptNo}`, payload);
      setEditingSale(null);
      setSelectedSale(null);
      void refetch();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not save edits.");
    } finally {
      setEditLoading(false);
    }
  };

  const openVoidDialog = useCallback(() => {
    setVoidSale(selectedSale ?? null);
  }, [selectedSale]);

  const closeVoidDialog = useCallback(() => {
    setVoidSale(null);
  }, []);

  const handleSaveVoid = async (reason: string) => {
    if (!selectedSale) return;
    setVoidLoading(true);
    try {
      await apiPost(`/api/sales/${selectedSale.receiptNo}/void`, {
        clientRequestId: crypto.randomUUID(),
        reason,
      });
      setVoidSale(null);
      setSelectedSale(null);
      void refetch();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not void document.");
    } finally {
      setVoidLoading(false);
    }
  };

  if (isLoading) {
    return (
      <Shell maxWidth="xl" padding="md">
        <div className="loading">Loading {title.toLowerCase()}…</div>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell maxWidth="xl" padding="md">
        <div className="error">Error: {(error as Error).message}</div>
        <GlassButton variant="secondary" onClick={() => refetch()}>
          Retry
        </GlassButton>
      </Shell>
    );
  }

  const rows = data?.rows ?? [];
  const summary = data?.summary ?? {
    totalCount: 0, openCount: 0, overdueCount: 0, paidCount: 0,
    voidedCount: 0, balanceDueTotal: 0, netTotal: 0, voidedTotal: 0,
  };
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title={title}
        actions={
          <GlassButton variant="secondary" onClick={() => refetch()}>
            Refresh
          </GlassButton>
        }
      />

      <GlassCard padding="md">
        <div className="filter-bar">
          <GlassInput
            label="Search"
            placeholder="Search receipt, customer, item…"
            value={text}
            onChange={handleSearch}
          />
          <GlassSelect
            label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Status</option>
            <option value="completed">Completed</option>
            <option value="voided">Voided</option>
          </GlassSelect>
          <GlassSelect
            label="Payment Status"
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Payment</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="overdue">Overdue</option>
            <option value="voided">Voided</option>
          </GlassSelect>
          <GlassSelect
            label="Payment Method"
            value={payment}
            onChange={(e) => {
              setPayment(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Payment</option>
            <option value="Cash">Cash</option>
            <option value="GCash">GCash</option>
            <option value="Maya">Maya</option>
            <option value="Bank transfer">Bank transfer</option>
          </GlassSelect>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            placeholder="From"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => { setToDate(e.target.value); setPage(1); }}
            placeholder="To"
          />
        </div>

        <div style={{ marginBottom: "0.75rem", fontSize: "0.875rem", color: "var(--text-3)" }}>
          <strong>Summary:</strong>{" "}
          {summary.totalCount} total &bull;{" "}
          {summary.netTotal.toLocaleString("en-PH", {
            style: "currency",
            currency: "PHP",
          })} net &bull;{" "}
          {summary.openCount} open &bull;{" "}
          {summary.overdueCount} overdue &bull;{" "}
          {summary.voidedCount} voided
        </div>

        <GlassTable caption={title}>
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Receipt No.</GlassTableHeader>
              <GlassTableHeader>Date</GlassTableHeader>
              <GlassTableHeader>Doc Date</GlassTableHeader>
              <GlassTableHeader>Customer</GlassTableHeader>
              <GlassTableHeader>User</GlassTableHeader>
              <GlassTableHeader>Subtotal</GlassTableHeader>
              <GlassTableHeader>Discount</GlassTableHeader>
              <GlassTableHeader>Total</GlassTableHeader>
              <GlassTableHeader>Method</GlassTableHeader>
              <GlassTableHeader>Status</GlassTableHeader>
              <GlassTableHeader>Doc Type</GlassTableHeader>
              <GlassTableHeader>Balance</GlassTableHeader>
              <GlassTableHeader>Payment</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((row: SaleRow) => (
              <GlassTableRow key={row.receiptNo}>
                <GlassTableCell
                  onClick={() => fetchSaleDetail(row.receiptNo)}
                  style={{
                    cursor: "pointer",
                    textDecoration: "underline",
                    color: "var(--accent)",
                    fontWeight: "500",
                  }}
                >
                  {row.receiptNo}
                </GlassTableCell>
                <GlassTableCell>{row.date}</GlassTableCell>
                <GlassTableCell>{row.docDate}</GlassTableCell>
                <GlassTableCell>{row.customerName}</GlassTableCell>
                <GlassTableCell>{row.userName}</GlassTableCell>
                <GlassTableCell>{row.subtotal.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.discount.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.total.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.paymentMethod}</GlassTableCell>
                <GlassTableCell>{row.status}</GlassTableCell>
                <GlassTableCell>{row.docType}</GlassTableCell>
                <GlassTableCell>{row.balanceDue.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.paymentStatus}</GlassTableCell>
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} {title.toLowerCase()}</div>
        <div>
          <label>Page size: </label>
          <GlassSelect
            label="Page size"
            value={String(pageSize)}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZES.map((ps) => (
              <option key={ps} value={String(ps)}>
                {ps}
              </option>
            ))}
          </GlassSelect>
        </div>
        <div>
          Page {page} of {pageCount}
          <div className="btn-group">
            <GlassButton
              variant="secondary"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Prev
            </GlassButton>
            <GlassButton
              variant="secondary"
              size="sm"
              disabled={page >= pageCount}
              onClick={() => setPage(page + 1)}
            >
              Next
            </GlassButton>
          </div>
        </div>
      </div>

      {selectedSale && (
        <SaleDetailDialog
          sale={selectedSale}
          isAdmin={isAdmin}
          isLoading={detailLoading}
          onClose={closeDetail}
          onPrint={handlePrint}
          onEdit={openEditDialog}
          onVoid={openVoidDialog}
        />
      )}

      {editingSale && (
        <EditSaleDialog
          sale={editingSale}
          isAdmin={isAdmin}
          isLoading={editLoading}
          onClose={closeEditDialog}
          onSave={handleSaveEdit}
        />
      )}

      {voidSale && (
        <VoidSaleDialog
          sale={voidSale}
          isLoading={voidLoading}
          onClose={closeVoidDialog}
          onSave={handleSaveVoid}
        />
      )}
    </Shell>
  );
}
