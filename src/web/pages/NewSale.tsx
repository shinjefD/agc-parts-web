import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { apiGet, apiPost } from "../api";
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

const TERMS_BY_CUSTOMER_TYPE: Record<string, string> = {
  "walk-in": "Due on receipt",
  mechanic: "Net 15",
  reseller: "Net 30",
};

interface ProductOption {
  sku: string;
  name: string;
  sellingPrice: number;
}

interface CustomerOption {
  id: string;
  name: string;
  type: string;
  mobile: string;
}

interface LineItem {
  sku: string;
  name: string;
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
  customerName: string;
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
  name: "",
  qty: 1,
  unitPrice: undefined,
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
    customerName: "",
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
  const [savedDoc, setSavedDoc] = useState<{ receiptNo: string; total: number; docType: string } | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddType, setQuickAddType] = useState<"walk-in" | "mechanic" | "reseller">("walk-in");
  const [quickAddMobile, setQuickAddMobile] = useState("");
  const [quickAddAddress, setQuickAddAddress] = useState("");
  const [quickAddError, setQuickAddError] = useState("");
  const [quickAddSubmitting, setQuickAddSubmitting] = useState(false);

  const today = new Date().toISOString().split("T")[0];

  // Initialize dates on mount
  useEffect(() => {
    if (!form.docDate) {
      setForm((prev) => ({ ...prev, docDate: today }));
    }
    if (!form.dueDate && form.terms !== "Custom") {
      setForm((prev) => ({ ...prev, dueDate: computeDueDate(today, prev.terms) }));
    }
  }, []);

  // Recompute due date when terms or docDate changes
  useEffect(() => {
    if (form.terms !== "Custom" && form.docDate) {
      setForm((prev) => ({ ...prev, dueDate: computeDueDate(prev.docDate, prev.terms) }));
    }
  }, [form.terms, form.docDate]);

  const computeDueDate = (docDate: string, terms: string): string => {
    const d = new Date(docDate + "T00:00:00");
    switch (terms) {
      case "Net 7": d.setDate(d.getDate() + 7); break;
      case "Net 15": d.setDate(d.getDate() + 15); break;
      case "Net 30": d.setDate(d.getDate() + 30); break;
      default: break;
    }
    return d.toISOString().split("T")[0];
  };

  const suggestTerms = useCallback((customerType: string) => {
    return TERMS_BY_CUSTOMER_TYPE[customerType] ?? "Due on receipt";
  }, []);

  // Load products for SKU picker
  useEffect(() => {
    let cancelled = false;
    async function loadProducts() {
      try {
        const data = await apiGet<{ rows: Array<{ sku: string; name: string; selling_price: number }> }>(
          `/api/products?page=1&pageSize=500`
        );
        if (!cancelled) {
          setProducts(data.rows.map((p) => ({
            sku: p.sku,
            name: p.name,
            sellingPrice: p.selling_price,
          })));
        }
      } catch {
        // Ignore product load errors; picker will be empty
      }
    }
    loadProducts();
    return () => { cancelled = true; };
  }, []);

  // Load customers for picker
  useEffect(() => {
    let cancelled = false;
    async function loadCustomers() {
      try {
        const data = await apiGet<{ rows: Array<{ id: string; name: string; type: string; mobile: string }> }>(
          `/api/customers?page=1&pageSize=500`
        );
        if (!cancelled) {
          setCustomers(data.rows);
        }
      } catch {
        // Ignore customer load errors
      }
    }
    loadCustomers();
    return () => { cancelled = true; };
  }, []);

  const filteredCustomers = customers.filter((c) =>
    c.id.toLowerCase().includes(customerSearch.toLowerCase()) ||
    c.name.toLowerCase().includes(customerSearch.toLowerCase())
  );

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

  const handleCustomerSelect = useCallback((customer: CustomerOption) => {
    setForm((prev) => ({
      ...prev,
      customerId: customer.id,
      customerName: customer.name,
      terms: suggestTerms(customer.type),
    }));
  }, [suggestTerms]);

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
        customerId: form.customerId || "WALK-IN",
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
      setSavedDoc({
        receiptNo: result.receiptNo,
        total: result.total,
        docType: form.docType,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create sales document.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setQuickAddError("");
    setQuickAddSubmitting(true);
    try {
      const result = await apiPost<{ ok: boolean; customer: CustomerOption }>(
        "/api/customers",
        {
          clientRequestId: crypto.randomUUID(),
          name: quickAddName.trim(),
          type: quickAddType,
          mobile: quickAddMobile.trim() || undefined,
          address: quickAddAddress.trim() || undefined,
        },
      );
      if (result.ok) {
        setCustomers((prev) => [result.customer, ...prev]);
        handleCustomerSelect(result.customer);
        setShowQuickAdd(false);
        setQuickAddName("");
        setQuickAddMobile("");
        setQuickAddAddress("");
      }
    } catch (err) {
      setQuickAddError(
        err instanceof Error ? err.message : "Could not create customer.",
      );
    } finally {
      setQuickAddSubmitting(false);
    }
  };

  const subtotal = form.lines.reduce(
    (sum, line) => sum + line.qty * (line.unitPrice ?? 0),
    0,
  );

  const discountAmount =
    form.discountType === "amount"
      ? form.discountValue
      : (subtotal * form.discountValue) / 100;

  const vatLines = form.lines.filter((l) => l.taxCode === "VAT");
  const vatSubtotal = vatLines.reduce(
    (sum, l) => sum + l.qty * (l.unitPrice ?? 0),
    0,
  );
  const taxAmount = form.taxMode === "VAT" ? vatSubtotal * 0.12 : 0;

  const total = subtotal - discountAmount + taxAmount;

  const resetSale = () => {
    setSavedDoc(null);
    setForm((prev) => ({
      ...prev,
      docNumber: "",
      customerId: "",
      customerName: "",
      terms: "Due on receipt",
      dueDate: "",
      lines: [{ ...emptyLine }],
    }));
  };

  return (
    <Shell maxWidth="lg" padding="md">
      {savedDoc ? (
        <>
          <PageHeader title="Sale Saved" />
          <div style={{ textAlign: "center", padding: "2rem 0" }}>
            <GlassCard padding="lg">
              <h2 style={{ margin: "0 0 1rem", fontSize: "1.25rem" }}>
                {savedDoc.docType} Saved
              </h2>
              <p style={{ fontSize: "1.125rem", color: "var(--text-3)", margin: "0 0 1.5rem" }}>
                Receipt <strong>{savedDoc.receiptNo}</strong> — Total:
                <strong style={{ fontSize: "1.5rem" }}>{new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(savedDoc.total)}</strong>
              </p>
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "center", flexWrap: "wrap" }}>
                <GlassButton onClick={() => window.print()}>
                  Print / PDF
                </GlassButton>
                <GlassButton variant="secondary" onClick={resetSale}>
                  Start New Sale
                </GlassButton>
                {isAdmin && (
                  <GlassButton variant="secondary" onClick={() => {
                    setSavedDoc(null);
                    navigate(`/receipts`);
                  }}>
                    View in Receipts
                  </GlassButton>
                )}
              </div>
            </GlassCard>
          </div>
        </>
      ) : (
        <>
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
                <div style={{ position: "relative" }}>
                  <label style={{ display: "block", fontSize: "0.875rem", color: "var(--text-3)", marginBottom: "0.25rem" }}>Customer</label>
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer (e.g. WALK-IN, CUST-0001)"
                    style={{
                      width: "100%",
                      padding: "0.5rem 0.75rem",
                      fontSize: "0.875rem",
                      border: "1px solid var(--border)",
                      borderRadius: "0.5rem",
                      background: "var(--input-bg)",
                    }}
                  />
                  {filteredCustomers.length > 0 && customerSearch.trim() && (
                    <div style={{
                      position: "absolute",
                      top: "100%",
                      left: 0,
                      right: 0,
                      background: "var(--popover-bg)",
                      border: "1px solid var(--border)",
                      borderTop: "none",
                      borderRadius: "0 0 0.5rem 0.5rem",
                      zIndex: 50,
                      maxHeight: "200px",
                      overflowY: "auto",
                    }}>
                      {filteredCustomers.slice(0, 8).map((c) => (
                        <div
                          key={c.id}
                          onClick={() => handleCustomerSelect(c)}
                          style={{
                            padding: "0.5rem 0.75rem",
                            fontSize: "0.875rem",
                            cursor: "pointer",
                            borderBottom: "1px solid var(--border-subtle)",
                          }}
                        >
                          <div style={{ fontWeight: "500" }}>{c.name}</div>
                          <div style={{ fontSize: "0.75rem", color: "var(--text-3)" }}>
                            {c.id} · {c.type}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <GlassButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowQuickAdd(true)}
                    style={{
                      marginTop: "0.5rem",
                      fontSize: "0.75rem",
                      padding: "0.25rem 0.75rem",
                    }}
                  >
                    Quick-Add Customer
                  </GlassButton>
                </div>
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
                      <GlassTableHeader>Product Name</GlassTableHeader>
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
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              handleLineChange(index, "sku", val);
                              const match = products.find((p) => p.sku === val);
                              if (match) {
                                handleLineChange(index, "name", match.name);
                                handleLineChange(index, "description", match.name);
                                if (!isAdmin) {
                                  handleLineChange(index, "unitPrice", match.sellingPrice);
                                }
                              }
                            }}
                            label=""
                          />
                        </GlassTableCell>
                        <GlassTableCell>
                          <GlassInput
                            value={line.name}
                            onChange={(e) =>
                              handleLineChange(index, "name", e.target.value)
                            }
                            label=""
                            placeholder="Product name"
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
                        {!isAdmin && line.unitPrice !== undefined && (
                          <GlassTableCell>
                            <span style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>
                              {new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(line.unitPrice)}
                            </span>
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

              <div style={{ marginTop: "1rem", fontSize: "0.875rem", color: "var(--text-3)", display: "grid", gridTemplateColumns: "1fr auto", gap: "0.5rem" }}>
                <div>Subtotal: <span style={{ fontWeight: "600" }}>{subtotal.toFixed(2)} PHP</span></div>
                <div style={{ textAlign: "right" }}>
                  Discount: {discountAmount.toFixed(2)} PHP
                </div>
                <div style={{ textAlign: "right" }}>
                  VAT (12%): {taxAmount.toFixed(2)} PHP
                </div>
                <div style={{ textAlign: "right", fontWeight: "600", fontSize: "1rem" }}>
                  Total: {total.toFixed(2)} PHP
                </div>
              </div>

              <button type="submit" disabled={submitting} style={{ marginTop: "1rem" }}>
                {submitting ? "Saving…" : "Save Sale"}
              </button>
            </form>
          </GlassCard>
        </>
      )}
      {showQuickAdd && (
        <div style={{
          position: "fixed",
          inset: 0,
          background: "var(--overlay-scrim)",
          zIndex: 100,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}>
          <GlassCard padding="lg" style={{ width: "400px", maxWidth: "90vw", background: "var(--surface-dialog)" }}>
            <h2 style={{ margin: "0 0 1rem", fontSize: "1.125rem" }}>Add Customer</h2>
            {quickAddError && <div className="error" style={{ marginBottom: "0.75rem" }}>{quickAddError}</div>}
            <form onSubmit={handleQuickAddSubmit}>
              <GlassInput
                label="Name (required)"
                value={quickAddName}
                onChange={(e) => setQuickAddName(e.target.value)}
                required
              />
              <GlassSelect
                label="Type"
                value={quickAddType}
                onChange={(e) => setQuickAddType(e.target.value as "walk-in" | "mechanic" | "reseller")}
              >
                <option value="walk-in">Walk-in</option>
                <option value="mechanic">Mechanic</option>
                <option value="reseller">Reseller</option>
              </GlassSelect>
              <GlassInput
                label="Mobile (optional)"
                value={quickAddMobile}
                onChange={(e) => setQuickAddMobile(e.target.value)}
                placeholder="0912-345-6789"
              />
              <GlassInput
                label="Address (optional)"
                value={quickAddAddress}
                onChange={(e) => setQuickAddAddress(e.target.value)}
              />
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <GlassButton variant="secondary" onClick={() => setShowQuickAdd(false)} disabled={quickAddSubmitting}>
                  Cancel
                </GlassButton>
                <button type="submit" disabled={quickAddSubmitting} style={{ width: "100px" }}>
                  {quickAddSubmitting ? "Saving…" : "Create Customer"}
                </button>
              </div>
            </form>
          </GlassCard>
        </div>
      )}
    </Shell>
  );
}
