import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { apiPost } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassButton } from "../components/GlassButton";
import {
  GlassTable,
  GlassTableHead,
  GlassTableRow,
  GlassTableHeader,
  GlassTableBody,
  GlassTableCell,
} from "../components/GlassTable";
import { PageHeader } from "../components/Shell";

const PAYMENT_METHODS = ["Cash", "GCash", "Maya", "Bank transfer"];
const DOC_TYPES = ["Sales Receipt", "Invoice"];
const TERMS = ["Due on receipt", "Net 7", "Net 15", "Net 30", "Custom"];
const TAX_CODES = ["VAT", "Exempt"];

interface LineItem {
  sku: string;
  qty: number;
  unitPrice?: number;
  description: string;
  taxCode: "VAT" | "Exempt";
}

interface SaleForm {
  docType: "Sales Receipt" | "Invoice";
  docNumber: string;
  docDate: string;
  customerId: string;
  terms: string;
  dueDate: string;
  taxMode: "Non-VAT" | "VAT";
  discountType: "amount" | "percent";
  discountValue: number;
  paymentMethod: string;
  lines: LineItem[];
}

const emptyLine: LineItem = {
  sku: "",
  qty: 1,
  description: "",
  taxCode: "VAT",
};

export default function NewSalePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const navigate = useNavigate();
  const [form, setForm] = useState<SaleForm>({
    docType: "Sales Receipt",
    docNumber: "",
    docDate: "",
    customerId: "",
    terms: "Due on receipt",
    dueDate: "",
    taxMode: "Non-VAT",
    discountType: "amount",
    discountValue: 0,
    paymentMethod: "Cash",
    lines: [{ ...emptyLine }],
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const today = new Date().toISOString().split("T")[0];

  useCallback(() => {
    if (!form.docDate) {
      setForm((prev) => ({ ...prev, docDate: today }));
    }
    if (!form.dueDate && form.terms !== "Custom") {
      setForm((prev) => ({ ...prev, dueDate: today }));
    }
  }, [form.docDate, form.dueDate, form.terms, today]);

  const handleLineChange = useCallback(
    (index: number, field: keyof LineItem, value: string | number) => {
      setForm((prev) => {
        const lines = [...prev.lines];
        lines[index] = { ...lines[index], [field]: value };
        return { ...prev, lines };
      });
    },
    [],
  );

  const addLine = useCallback(() => {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, { ...emptyLine }] }));
  }, []);

  const removeLine = useCallback((index: number) => {
    setForm((prev) => {
      const lines = [...prev.lines];
      lines.splice(index, 1);
      return { ...prev, lines };
    });
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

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

    if (form.docType === "Sales Receipt" && !form.paymentMethod) {
      setError("Sales receipts require a payment method.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        clientRequestId: crypto.randomUUID(),
        docType: form.docType,
        docNumber: form.docNumber || undefined,
        docDate: form.docDate || undefined,
        customerId: form.customerId,
        terms: form.terms,
        dueDate: form.dueDate || undefined,
        taxMode: form.taxMode,
        discountType: form.discountType,
        discountValue: form.discountValue,
        paymentMethod:
          form.docType === "Sales Receipt" ? form.paymentMethod : undefined,
        lines: form.lines.map((line) => ({
          sku: line.sku,
          qty: line.qty,
          ...(isAdmin && line.unitPrice !== undefined
            ? { unit_price: line.unitPrice }
            : {}),
          ...(line.description ? { description: line.description } : {}),
          tax_code: line.taxCode,
        })),
      };

      const result = await apiPost<{ receiptNo: string; total: number }>(
        "/api/sales",
        payload,
      );
      void result;
      navigate("/receipts");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create sales document.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const subtotal = form.lines.reduce(
    (sum, line) => sum + line.qty * (line.unitPrice ?? 0),
    0,
  );

  return (
    <Shell maxWidth="lg" padding="md">
      <PageHeader
        title="New Sale"
        actions={
          <GlassButton variant="secondary" onClick={() => navigate("/receipts")}>
            Back to Receipts
          </GlassButton>
        }
      />

      {error && <div className="error">{error}</div>}

      <GlassCard padding="lg">
        <form onSubmit={handleSubmit}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <GlassSelect
              label="Document Type"
              value={form.docType}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, docType: e.target.value as "Sales Receipt" | "Invoice" }))
              }
            >
              {DOC_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </GlassSelect>
            <GlassInput
              label="Document Number (optional)"
              value={form.docNumber}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, docNumber: e.target.value }))
              }
              maxLength={40}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginTop: "0.75rem" }}>
            <GlassInput
              label="Customer"
              value={form.customerId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, customerId: e.target.value }))
              }
              placeholder="e.g. WALK-IN or CUST-0001"
              required
            />
            <GlassSelect
              label="Terms"
              value={form.terms}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, terms: e.target.value as string }))
              }
            >
              {TERMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </GlassSelect>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginTop: "0.75rem" }}>
            <GlassInput
              label="Document Date"
              type="date"
              value={form.docDate}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, docDate: e.target.value }))
              }
            />
            <GlassInput
              label="Due Date"
              type="date"
              value={form.dueDate}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, dueDate: e.target.value }))
              }
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginTop: "0.75rem" }}>
            <GlassSelect
              label="Tax Mode"
              value={form.taxMode}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, taxMode: e.target.value as "Non-VAT" | "VAT" }))
              }
            >
              <option value="Non-VAT">Non-VAT</option>
              <option value="VAT">VAT 12%</option>
            </GlassSelect>
            <GlassSelect
              label="Discount Type"
              value={form.discountType}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, discountType: e.target.value as "amount" | "percent" }))
              }
            >
              <option value="amount">Amount (PHP)</option>
              <option value="percent">Percent (%)</option>
            </GlassSelect>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginTop: "0.75rem" }}>
            <GlassInput
              label="Discount Value"
              type="number"
              min="0"
              step="0.01"
              value={form.discountValue}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, discountValue: Number(e.target.value) || 0 }))
              }
            />
            {form.docType === "Sales Receipt" && (
              <GlassSelect
                label="Payment Method"
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, paymentMethod: e.target.value as string }))
                }
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </GlassSelect>
            )}
          </div>

          <div style={{ marginTop: "1rem" }}>
            <h3>Line Items</h3>
            <GlassTable caption="Sale line items">
              <GlassTableHead>
                <GlassTableRow>
                  <GlassTableHeader>SKU</GlassTableHeader>
                  <GlassTableHeader>Description</GlassTableHeader>
                  <GlassTableHeader>Qty</GlassTableHeader>
                  {isAdmin && <GlassTableHeader>Unit Price</GlassTableHeader>}
                  <GlassTableHeader>Tax Code</GlassTableHeader>
                  <GlassTableHeader>Line Total</GlassTableHeader>
                  <GlassTableHeader>Action</GlassTableHeader>
                </GlassTableRow>
              </GlassTableHead>
              <GlassTableBody>
                {form.lines.map((line, index) => (
                  <GlassTableRow key={index}>
                    <GlassTableCell>
                      <GlassInput
                        value={line.sku}
                        onChange={(e) =>
                          handleLineChange(index, "sku", e.target.value.toUpperCase())
                        }
                        label=""
                      />
                    </GlassTableCell>
                    <GlassTableCell>
                      <GlassInput
                        value={line.description}
                        onChange={(e) =>
                          handleLineChange(index, "description", e.target.value)
                        }
                        label=""
                        placeholder="Defaults to product name"
                      />
                    </GlassTableCell>
                    <GlassTableCell>
                      <GlassInput
                        type="number"
                        min="1"
                        max="10000"
                        value={line.qty}
                        onChange={(e) =>
                          handleLineChange(index, "qty", Number(e.target.value) || 1)
                        }
                        label=""
                      />
                    </GlassTableCell>
                    {isAdmin && (
                      <GlassTableCell>
                        <GlassInput
                          type="number"
                          min="0.01"
                          max="1000000"
                          step="0.01"
                          value={line.unitPrice ?? ""}
                          onChange={(e) =>
                            handleLineChange(
                              index,
                              "unitPrice",
                              Number(e.target.value) || 0,
                            )
                          }
                          label=""
                          placeholder="Catalog price"
                        />
                      </GlassTableCell>
                    )}
                    <GlassTableCell>
                      <GlassSelect
                        value={line.taxCode}
                        onChange={(e) =>
                          handleLineChange(index, "taxCode", e.target.value as "VAT" | "Exempt")
                        }
                        label=""
                      >
                        {TAX_CODES.map((tc) => (
                          <option key={tc} value={tc}>
                            {tc}
                          </option>
                        ))}
                      </GlassSelect>
                    </GlassTableCell>
                    <GlassTableCell style={{ textAlign: "right" }}>
                      {(line.qty * (line.unitPrice ?? 0)).toFixed(2)}
                    </GlassTableCell>
                    <GlassTableCell style={{ textAlign: "center" }}>
                      <GlassButton
                        variant="secondary"
                        size="sm"
                        onClick={() => removeLine(index)}
                        disabled={form.lines.length === 1}
                      >
                        Remove
                      </GlassButton>
                    </GlassTableCell>
                  </GlassTableRow>
                ))}
              </GlassTableBody>
            </GlassTable>
            <GlassButton
              variant="secondary"
              size="sm"
              onClick={addLine}
              style={{ marginTop: "0.5rem" }}
            >
              Add Line
            </GlassButton>
          </div>

          <div style={{ marginTop: "1rem", fontSize: "0.875rem", color: "#64748b" }}>
            Subtotal: {subtotal.toFixed(2)} PHP
          </div>

          <button type="submit" disabled={submitting} style={{ marginTop: "1rem" }}>
            {submitting ? "Saving…" : "Save Sale"}
          </button>
        </form>
      </GlassCard>
    </Shell>
  );
}
