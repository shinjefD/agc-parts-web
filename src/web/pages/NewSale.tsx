import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { apiGet, apiPost } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassDateInput } from "../components/GlassDateInput";
import { GlassButton } from "../components/GlassButton";
import { GlassBadge } from "../components/GlassBadge";
import { GlassDialog } from "../components/GlassDialog";
import { useToast } from "../components/Toast";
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

const peso = (v: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(
    v,
  );

export default function NewSalePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const navigate = useNavigate();
  const toast = useToast();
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
  const [savedDoc, setSavedDoc] = useState<{
    receiptNo: string;
    total: number;
    docType: string;
  } | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddType, setQuickAddType] = useState<
    "walk-in" | "mechanic" | "reseller"
  >("walk-in");
  const [quickAddMobile, setQuickAddMobile] = useState("");
  const [quickAddAddress, setQuickAddAddress] = useState("");
  const [quickAddError, setQuickAddError] = useState("");
  const [quickAddSubmitting, setQuickAddSubmitting] = useState(false);

  const today = new Date().toISOString().split("T")[0];

  useEffect(() => {
    if (!form.docDate) {
      setForm((prev) => ({ ...prev, docDate: today }));
    }
    if (!form.dueDate && form.terms !== "Custom") {
      setForm((prev) => ({
        ...prev,
        dueDate: computeDueDate(today, prev.terms),
      }));
    }
    // Run only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (form.terms !== "Custom" && form.docDate) {
      setForm((prev) => ({
        ...prev,
        dueDate: computeDueDate(prev.docDate, prev.terms),
      }));
    }
  }, [form.terms, form.docDate]);

  const computeDueDate = (docDate: string, terms: string): string => {
    const d = new Date(docDate + "T00:00:00");
    switch (terms) {
      case "Net 7":
        d.setDate(d.getDate() + 7);
        break;
      case "Net 15":
        d.setDate(d.getDate() + 15);
        break;
      case "Net 30":
        d.setDate(d.getDate() + 30);
        break;
      default:
        break;
    }
    return d.toISOString().split("T")[0];
  };

  const suggestTerms = useCallback((customerType: string) => {
    return TERMS_BY_CUSTOMER_TYPE[customerType] ?? "Due on receipt";
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadProducts() {
      try {
        const data = await apiGet<{
          rows: Array<{
            sku: string;
            name: string;
            sellingPrice?: number;
            selling_price?: number;
          }>;
        }>(`/api/products?page=1&pageSize=500`);
        if (!cancelled) {
          setProducts(
            data.rows.map((p) => ({
              sku: p.sku,
              name: p.name,
              sellingPrice: Number(p.sellingPrice ?? p.selling_price ?? 0),
            })),
          );
        }
      } catch {
        // Ignore product load errors; picker will be empty
      }
    }
    loadProducts();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCustomers() {
      try {
        const data = await apiGet<{
          rows: Array<{
            customerId?: string;
            id?: string;
            name: string;
            type: string;
            mobile: string;
          }>;
        }>(`/api/customers?page=1&pageSize=500`);
        if (!cancelled) {
          setCustomers(
            data.rows.map((c) => ({
              id: c.customerId ?? c.id ?? "",
              name: c.name,
              type: c.type,
              mobile: c.mobile,
            })),
          );
        }
      } catch {
        // Ignore customer load errors
      }
    }
    loadCustomers();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredCustomers = customers.filter(
    (c) =>
      c.id.toLowerCase().includes(customerSearch.toLowerCase()) ||
      c.name.toLowerCase().includes(customerSearch.toLowerCase()),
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

  const handleCustomerSelect = useCallback(
    (customer: CustomerOption) => {
      setForm((prev) => ({
        ...prev,
        customerId: customer.id,
        customerName: customer.name,
        terms: suggestTerms(customer.type),
      }));
      setCustomerSearch(`${customer.name} (${customer.id})`);
    },
    [suggestTerms],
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
      toast.success(`${result.receiptNo} saved.`, "Sale completed");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create sales document.",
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
      const result = await apiPost<{
        ok: boolean;
        customer: {
          customerId?: string;
          id?: string;
          name: string;
          type: string;
          mobile: string;
        };
      }>("/api/customers", {
        clientRequestId: crypto.randomUUID(),
        name: quickAddName.trim(),
        type: quickAddType,
        mobile: quickAddMobile.trim() || undefined,
        address: quickAddAddress.trim() || undefined,
      });
      if (result.ok) {
        const created: CustomerOption = {
          id: result.customer.customerId ?? result.customer.id ?? "",
          name: result.customer.name,
          type: result.customer.type,
          mobile: result.customer.mobile,
        };
        setCustomers((prev) => [created, ...prev]);
        handleCustomerSelect(created);
        setShowQuickAdd(false);
        setQuickAddName("");
        setQuickAddMobile("");
        setQuickAddAddress("");
        toast.success("Customer added and selected.", "Customer created");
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
    setCustomerSearch("");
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
          <GlassCard padding="lg" className="saved-sale-card">
            <span className="saved-sale-icon" aria-hidden="true">
              ✓
            </span>
            <h2 className="saved-sale-title">{savedDoc.docType} Saved</h2>
            <p className="saved-sale-meta">
              Receipt <strong>{savedDoc.receiptNo}</strong>
            </p>
            <div className="saved-sale-total">{peso(savedDoc.total)}</div>
            <div className="saved-sale-actions">
              <GlassButton icon="print" onClick={() => window.print()}>
                Print / PDF
              </GlassButton>
              <GlassButton variant="secondary" onClick={resetSale}>
                Start New Sale
              </GlassButton>
              {isAdmin && (
                <GlassButton
                  variant="secondary"
                  onClick={() => {
                    setSavedDoc(null);
                    navigate(`/receipts`);
                  }}
                >
                  View in Receipts
                </GlassButton>
              )}
            </div>
          </GlassCard>
        </>
      ) : (
        <>
          <PageHeader
            title="New Sale"
            subtitle="Sales receipt or invoice · lines and totals are checked on save"
            actions={
              <GlassButton
                variant="secondary"
                onClick={() => navigate("/receipts")}
              >
                Back to Receipts
              </GlassButton>
            }
          />

          {error && (
            <div className="dialog-callout" role="alert">
              {error}
            </div>
          )}

          <GlassCard padding="lg">
            <form onSubmit={handleSubmit} className="sale-form">
              <div className="field-row field-row--2">
                <GlassSelect
                  label="Document Type"
                  value={form.docType}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      docType: e.target.value as "Sales Receipt" | "Invoice",
                    }))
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
                    setForm((prev) => ({
                      ...prev,
                      docNumber: e.target.value,
                    }))
                  }
                  maxLength={40}
                  placeholder="Defaults to receipt number"
                />
              </div>

              <div className="field-row field-row--2">
                <div className="customer-picker">
                  <GlassInput
                    label="Customer"
                    value={customerSearch}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        customerId: "",
                        customerName: "",
                      }));
                    }}
                    placeholder="Search customer (e.g. WALK-IN, CUST-0001)"
                    startIcon="search"
                    helper={
                      form.customerName
                        ? `Selected: ${form.customerName}`
                        : "Leave blank for WALK-IN."
                    }
                  />
                  {filteredCustomers.length > 0 && customerSearch.trim() && (
                    <div
                      className="popover suggestion-list"
                      role="listbox"
                      aria-label="Customer suggestions"
                    >
                      {filteredCustomers.slice(0, 8).map((c) => (
                        <button
                          type="button"
                          key={c.id}
                          className="suggestion"
                          onClick={() => handleCustomerSelect(c)}
                        >
                          <span className="suggestion__title">{c.name}</span>
                          <span className="suggestion__meta">
                            {c.id} · {c.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    icon="plus"
                    className="customer-picker__add"
                    onClick={() => setShowQuickAdd(true)}
                  >
                    Quick-Add Customer
                  </GlassButton>
                </div>
                <GlassSelect
                  label="Terms"
                  value={form.terms}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, terms: e.target.value }))
                  }
                >
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </GlassSelect>
              </div>

              <div className="field-row field-row--2">
                <GlassDateInput
                  label="Document Date"
                  value={form.docDate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, docDate: e.target.value }))
                  }
                />
                <GlassDateInput
                  label="Due Date"
                  value={form.dueDate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dueDate: e.target.value }))
                  }
                />
              </div>

              <div className="field-row field-row--2">
                <GlassSelect
                  label="Tax Mode"
                  value={form.taxMode}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      taxMode: e.target.value as "Non-VAT" | "VAT",
                    }))
                  }
                >
                  <option value="Non-VAT">Non-VAT</option>
                  <option value="VAT">VAT 12%</option>
                </GlassSelect>
                <GlassSelect
                  label="Discount Type"
                  value={form.discountType}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      discountType: e.target.value as "amount" | "percent",
                    }))
                  }
                >
                  <option value="amount">Amount (PHP)</option>
                  <option value="percent">Percent (%)</option>
                </GlassSelect>
              </div>

              <div className="field-row field-row--2">
                <GlassInput
                  label="Discount Value"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.discountValue}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      discountValue: Number(e.target.value) || 0,
                    }))
                  }
                />
                {form.docType === "Sales Receipt" && (
                  <GlassSelect
                    label="Payment Method"
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        paymentMethod: e.target.value,
                      }))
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

              <div className="sale-lines">
                <div className="sale-lines__head">
                  <h3 className="dialog-section-title">Line Items</h3>
                  <GlassBadge tone="neutral" plain>
                    {form.lines.length} / 40 lines
                  </GlassBadge>
                </div>
                <GlassTable caption="Sale line items">
                  <GlassTableHead>
                    <GlassTableRow>
                      <GlassTableHeader>SKU / Qty</GlassTableHeader>
                      <GlassTableHeader>Product Name</GlassTableHeader>
                      {isAdmin && (
                        <GlassTableHeader numeric>Unit Price</GlassTableHeader>
                      )}
                      <GlassTableHeader>Tax Code</GlassTableHeader>
                      <GlassTableHeader numeric>Line Total</GlassTableHeader>
                      <GlassTableHeader>Action</GlassTableHeader>
                    </GlassTableRow>
                  </GlassTableHead>
                  <GlassTableBody>
                    {form.lines.map((line, index) => (
                      <GlassTableRow key={index}>
                        <GlassTableCell>
                          <div className="line-qty-group">
                            <GlassInput
                              aria-label={`Line ${index + 1} SKU`}
                              className="sale-line-field"
                              value={line.sku}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                handleLineChange(index, "sku", val);
                                const match = products.find(
                                  (p) => p.sku === val,
                                );
                                if (match) {
                                  handleLineChange(index, "name", match.name);
                                  handleLineChange(
                                    index,
                                    "description",
                                    match.name,
                                  );
                                  if (!isAdmin) {
                                    handleLineChange(
                                      index,
                                      "unitPrice",
                                      match.sellingPrice,
                                    );
                                  }
                                }
                              }}
                              placeholder="SKU"
                            />
                            <GlassInput
                              aria-label={`Line ${index + 1} quantity`}
                              className="sale-line-field sale-line-field--qty"
                              type="number"
                              min="1"
                              max="10000"
                              value={line.qty}
                              onChange={(e) =>
                                handleLineChange(
                                  index,
                                  "qty",
                                  Number(e.target.value) || 1,
                                )
                              }
                            />
                          </div>
                        </GlassTableCell>
                        <GlassTableCell>
                          <GlassInput
                            aria-label={`Line ${index + 1} product name`}
                            className="sale-line-field"
                            value={line.name}
                            onChange={(e) =>
                              handleLineChange(index, "name", e.target.value)
                            }
                            placeholder="Product name"
                          />
                        </GlassTableCell>
                        {isAdmin && (
                          <GlassTableCell numeric>
                            <GlassInput
                              aria-label={`Line ${index + 1} unit price`}
                              className="sale-line-field"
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
                              placeholder="Catalog price"
                            />
                          </GlassTableCell>
                        )}
                        <GlassTableCell>
                          <GlassSelect
                            aria-label={`Line ${index + 1} tax code`}
                            value={line.taxCode}
                            onChange={(e) =>
                              handleLineChange(
                                index,
                                "taxCode",
                                e.target.value as "VAT" | "Exempt",
                              )
                            }
                          >
                            {TAX_CODES.map((tc) => (
                              <option key={tc} value={tc}>
                                {tc}
                              </option>
                            ))}
                          </GlassSelect>
                        </GlassTableCell>
                        <GlassTableCell numeric>
                          {(line.qty * (line.unitPrice ?? 0)).toFixed(2)}
                        </GlassTableCell>
                        <GlassTableCell>
                          <GlassButton
                            variant="ghost"
                            size="sm"
                            icon="trash"
                            aria-label={`Remove line ${index + 1}`}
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
                <div className="dialog-inline-actions">
                  <GlassButton
                    variant="secondary"
                    size="sm"
                    icon="plus"
                    onClick={addLine}
                  >
                    Add Line
                  </GlassButton>
                </div>
              </div>

              <div className="summary-box summary-box--right">
                <div className="summary-row">
                  <span className="summary-row__label">Subtotal</span>
                  <span className="summary-row__value">{peso(subtotal)}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-row__label">Discount</span>
                  <span className="summary-row__value">
                    − {peso(discountAmount)}
                  </span>
                </div>
                <div className="summary-row">
                  <span className="summary-row__label">VAT (12%)</span>
                  <span className="summary-row__value">{peso(taxAmount)}</span>
                </div>
                <div className="summary-row summary-row--total">
                  <span className="summary-row__label">Total</span>
                  <span className="summary-row__value">{peso(total)}</span>
                </div>
                <p className="summary-note">
                  Demo tax calculation — not a BIR-compliant invoice.
                </p>
              </div>

              <div className="sale-actions">
                <GlassButton
                  type="submit"
                  size="lg"
                  icon="check"
                  isLoading={submitting}
                >
                  {submitting ? "Saving…" : "Save Sale"}
                </GlassButton>
              </div>
            </form>
          </GlassCard>
        </>
      )}

      {showQuickAdd && (
        <GlassDialog
          title="Add Customer"
          subtitle="Quickly add a customer and select them on this sale."
          icon="users"
          size="md"
          onClose={() => setShowQuickAdd(false)}
          closeLabel="Close quick-add customer dialog"
          footer={
            <>
              <GlassButton
                variant="secondary"
                onClick={() => setShowQuickAdd(false)}
                disabled={quickAddSubmitting}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                form="quick-add-customer-form"
                icon="plus"
                isLoading={quickAddSubmitting}
              >
                {quickAddSubmitting ? "Saving…" : "Create Customer"}
              </GlassButton>
            </>
          }
        >
          {quickAddError && (
            <div className="dialog-callout" role="alert">
              {quickAddError}
            </div>
          )}
          <form
            id="quick-add-customer-form"
            onSubmit={handleQuickAddSubmit}
            className="dialog-form-stack"
          >
            <GlassInput
              label="Name (2–100 chars)"
              value={quickAddName}
              onChange={(e) => setQuickAddName(e.target.value)}
              required
              minLength={2}
              maxLength={100}
            />
            <GlassSelect
              label="Type"
              value={quickAddType}
              onChange={(e) =>
                setQuickAddType(
                  e.target.value as "walk-in" | "mechanic" | "reseller",
                )
              }
            >
              <option value="walk-in">Walk-in</option>
              <option value="mechanic">Mechanic</option>
              <option value="reseller">Reseller</option>
            </GlassSelect>
            <GlassInput
              label="Mobile (optional, 7–30 chars)"
              value={quickAddMobile}
              onChange={(e) => setQuickAddMobile(e.target.value)}
              placeholder="0912-345-6789"
              maxLength={30}
            />
            <GlassInput
              label="Address (optional, max 200 chars)"
              value={quickAddAddress}
              onChange={(e) => setQuickAddAddress(e.target.value)}
              maxLength={200}
            />
          </form>
        </GlassDialog>
      )}
    </Shell>
  );
}
