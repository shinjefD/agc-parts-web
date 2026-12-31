import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost, apiPut } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassTextarea } from "../components/GlassTextarea";
import { GlassDateInput } from "../components/GlassDateInput";
import { GlassButton } from "../components/GlassButton";
import { GlassBadge } from "../components/GlassBadge";
import { GlassDialog } from "../components/GlassDialog";
import { Pagination } from "../components/Pagination";
import { SkeletonTable } from "../components/Skeleton";
import { useToast } from "../components/Toast";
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

const money = (value: number) =>
  value.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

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
  const isVoided = sale.status?.toLowerCase().includes("voided");

  return (
    <GlassDialog
      title={`${sale.docType} — ${sale.receiptNo}`}
      subtitle={`Served by ${sale.userName} · ${sale.date}`}
      icon={sale.docType === "Invoice" ? "invoice" : "receipt"}
      size="xl"
      onClose={onClose}
      closeLabel="Close sale details"
      footer={
        <>
          <GlassButton
            variant="secondary"
            icon="print"
            onClick={onPrint}
            isLoading={isLoading}
          >
            Print
          </GlassButton>
          {isAdmin && !isVoided && (
            <>
              <GlassButton variant="secondary" icon="edit" onClick={onEdit}>
                Edit
              </GlassButton>
              <GlassButton variant="danger" icon="trash" onClick={onVoid}>
                Void
              </GlassButton>
            </>
          )}
        </>
      }
    >
      <div className="dialog-summary">
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Document No.</div>
          <div className="dialog-summary__value">{sale.docNumber || "—"}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Doc Date</div>
          <div className="dialog-summary__value">{sale.docDate}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Due Date</div>
          <div className="dialog-summary__value">{sale.dueDate || "—"}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Terms</div>
          <div className="dialog-summary__value">{sale.terms}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Tax Mode</div>
          <div className="dialog-summary__value">{sale.taxMode}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Payment Method</div>
          <div className="dialog-summary__value">
            {sale.paymentMethod || "—"}
          </div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Customer</div>
          <div className="dialog-summary__value">
            {sale.customerName} ({sale.customerId})
          </div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Total</div>
          <div className="dialog-summary__value">{money(sale.total)}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Balance Due</div>
          <div className="dialog-summary__value">{money(sale.balanceDue)}</div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Status</div>
          <div className="dialog-summary__value">
            <GlassBadge tone={isVoided ? "danger" : "success"}>
              {sale.status}
            </GlassBadge>
          </div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Payment</div>
          <div className="dialog-summary__value">
            <GlassBadge
              tone={
                sale.paymentStatus?.toLowerCase() === "paid"
                  ? "success"
                  : sale.paymentStatus?.toLowerCase() === "overdue"
                    ? "danger"
                    : "warning"
              }
            >
              {sale.paymentStatus}
            </GlassBadge>
          </div>
        </div>
        <div className="dialog-summary__item">
          <div className="dialog-summary__label">Serving User</div>
          <div className="dialog-summary__value">{sale.userName}</div>
        </div>
      </div>

      {sale.voidReason && (
        <div className="dialog-callout" role="note">
          <span className="dialog-callout__icon">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10.3 3.7L2.2 17.5a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0z" />
              <path d="M12 9v4.5M12 17.2h.01" />
            </svg>
          </span>
          <span>
            <strong>Void reason:</strong> {sale.voidReason}
            {sale.voidedBy ? ` (voided by ${sale.voidedBy})` : ""}
          </span>
        </div>
      )}

      <h3 className="dialog-section-title">Line Items</h3>
      <GlassTable caption={`Line items for ${sale.receiptNo}`}>
        <GlassTableHead>
          <GlassTableRow>
            <GlassTableHeader>SKU</GlassTableHeader>
            <GlassTableHeader>Name</GlassTableHeader>
            <GlassTableHeader>Description</GlassTableHeader>
            <GlassTableHeader numeric>Qty</GlassTableHeader>
            <GlassTableHeader numeric>Unit Price</GlassTableHeader>
            <GlassTableHeader numeric>Line Total</GlassTableHeader>
            <GlassTableHeader>Tax Code</GlassTableHeader>
            <GlassTableHeader numeric>Tax Amount</GlassTableHeader>
          </GlassTableRow>
        </GlassTableHead>
        <GlassTableBody>
          {sale.items.map((item) => (
            <GlassTableRow key={`${sale.receiptNo}-${item.sku}`}>
              <GlassTableCell>{item.sku}</GlassTableCell>
              <GlassTableCell>{item.name}</GlassTableCell>
              <GlassTableCell>{item.description || "—"}</GlassTableCell>
              <GlassTableCell numeric>{item.qty}</GlassTableCell>
              <GlassTableCell numeric>{money(item.unitPrice)}</GlassTableCell>
              <GlassTableCell numeric>{money(item.lineTotal)}</GlassTableCell>
              <GlassTableCell>{item.taxCode}</GlassTableCell>
              <GlassTableCell numeric>{money(item.taxAmount)}</GlassTableCell>
            </GlassTableRow>
          ))}
        </GlassTableBody>
      </GlassTable>
    </GlassDialog>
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
      lines: [
        ...prev.lines,
        {
          sku: "",
          name: "",
          description: "",
          qty: 1,
          unitPrice: 0,
          taxCode: "VAT",
        },
      ],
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
        ...(isAdmin && line.unitPrice !== undefined
          ? { unit_price: line.unitPrice }
          : {}),
        ...(line.description ? { description: line.description } : {}),
        tax_code: line.taxCode,
      })),
    };

    try {
      await onSave(payload);
    } catch {
      // Parent surfaces the error through a toast.
    }
  };

  return (
    <GlassDialog
      title={`Edit ${sale.docType} — ${sale.receiptNo}`}
      subtitle="Admin correction. The original values are stored in receipt history."
      icon="edit"
      tone="warning"
      size="xl"
      onClose={onClose}
      closeLabel="Close edit dialog"
      footer={
        <>
          <GlassButton
            variant="secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </GlassButton>
          <GlassButton
            type="submit"
            form="edit-sale-form"
            isLoading={isLoading}
          >
            {isLoading ? "Saving…" : "Save Changes"}
          </GlassButton>
        </>
      }
    >
      {error && (
        <div className="dialog-callout" role="alert">
          {error}
        </div>
      )}

      <form id="edit-sale-form" onSubmit={handleSubmit} className="dialog-form-stack">
        <div className="field-row field-row--2">
          <GlassTextarea
            label="Reason (required)"
            hint={`${form.reason.length}/160`}
            value={form.reason}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, reason: e.target.value }))
            }
            minLength={3}
            maxLength={160}
            rows={2}
            required
          />
          <GlassInput
            label="Document Number"
            value={form.docNumber}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, docNumber: e.target.value }))
            }
            maxLength={40}
            placeholder="Defaults to receipt number"
          />
        </div>

        <div className="field-row field-row--3">
          <GlassDateInput
            label="Doc Date"
            value={form.docDate || ""}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, docDate: e.target.value }))
            }
          />
          <GlassSelect
            label="Terms"
            value={form.terms}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, terms: e.target.value }))
            }
          >
            <option value="Due on receipt">Due on receipt</option>
            <option value="Net 7">Net 7</option>
            <option value="Net 15">Net 15</option>
            <option value="Net 30">Net 30</option>
            <option value="Custom">Custom</option>
          </GlassSelect>
          <GlassDateInput
            label="Due Date"
            value={form.dueDate || ""}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, dueDate: e.target.value }))
            }
          />
        </div>

        <div className="field-row">
          <GlassSelect
            label="Tax Mode"
            value={form.taxMode}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, taxMode: e.target.value }))
            }
          >
            <option value="Non-VAT">Non-VAT</option>
            <option value="VAT">VAT 12%</option>
          </GlassSelect>
          <GlassSelect
            label="Discount Type"
            value={form.discountType}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, discountType: e.target.value }))
            }
          >
            <option value="amount">Amount (PHP)</option>
            <option value="percent">Percent (%)</option>
          </GlassSelect>
          <GlassInput
            label="Discount Value"
            type="number"
            min="0"
            step="0.01"
            value={form.discountValue}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, discountValue: e.target.value }))
            }
          />
          {sale.docType === "Sales Receipt" && (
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
              <option value="Cash">Cash</option>
              <option value="GCash">GCash</option>
              <option value="Maya">Maya</option>
              <option value="Bank transfer">Bank transfer</option>
            </GlassSelect>
          )}
        </div>

        <div>
          <h3 className="dialog-section-title">Line Items</h3>
          <GlassTable wrapperClassName="dialog-table">
            <GlassTableHead>
              <GlassTableRow>
                <GlassTableHeader>SKU</GlassTableHeader>
                <GlassTableHeader>Name</GlassTableHeader>
                <GlassTableHeader>Description</GlassTableHeader>
                <GlassTableHeader numeric>Qty</GlassTableHeader>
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
                <GlassTableRow key={`${index}`}>
                  <GlassTableCell>
                    <input
                      className="glass-input glass-input--compact"
                      aria-label={`Line ${index + 1} SKU`}
                      value={line.sku}
                      onChange={(e) =>
                        handleLineChange(
                          index,
                          "sku",
                          e.target.value.toUpperCase(),
                        )
                      }
                    />
                  </GlassTableCell>
                  <GlassTableCell>{line.name || "—"}</GlassTableCell>
                  <GlassTableCell>
                    <input
                      className="glass-input glass-input--compact"
                      aria-label={`Line ${index + 1} description`}
                      value={line.description}
                      onChange={(e) =>
                        handleLineChange(index, "description", e.target.value)
                      }
                      placeholder="Defaults to product name"
                    />
                  </GlassTableCell>
                  <GlassTableCell numeric>
                    <input
                      className="glass-input glass-input--compact"
                      aria-label={`Line ${index + 1} quantity`}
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
                  </GlassTableCell>
                  {isAdmin && (
                    <GlassTableCell numeric>
                      <input
                        className="glass-input glass-input--compact"
                        aria-label={`Line ${index + 1} unit price`}
                        type="number"
                        min="0.01"
                        max="1000000"
                        step="0.01"
                        value={line.unitPrice?.toFixed(2) ?? ""}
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
                    <select
                      className="glass-select glass-select--compact"
                      aria-label={`Line ${index + 1} tax code`}
                      value={line.taxCode}
                      onChange={(e) =>
                        handleLineChange(index, "taxCode", e.target.value)
                      }
                    >
                      <option value="VAT">VAT</option>
                      <option value="Exempt">Exempt</option>
                    </select>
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
      </form>
    </GlassDialog>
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!reason || reason.length < 3 || reason.length > 160) {
      setError("Reason must be 3 to 160 characters.");
      return;
    }
    await onSave(reason);
  };

  return (
    <GlassDialog
      title={`Void ${sale.docType} — ${sale.receiptNo}`}
      subtitle="This action cannot be undone."
      icon="alert"
      tone="danger"
      size="sm"
      onClose={onClose}
      closeLabel="Close void dialog"
      footer={
        <>
          <GlassButton
            variant="secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </GlassButton>
          <GlassButton
            type="submit"
            form="void-sale-form"
            variant="danger"
            icon="trash"
            isLoading={isLoading}
          >
            {isLoading ? "Voiding…" : "Void Document"}
          </GlassButton>
        </>
      }
    >
      <div className="dialog-callout" role="note">
        <span className="dialog-callout__icon" aria-hidden="true">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10.3 3.7L2.2 17.5a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0z" />
            <path d="M12 9v4.5M12 17.2h.01" />
          </svg>
        </span>
        <span>
          Voiding restores stock and marks this document as voided. Voided
          documents cannot be edited or voided again.
        </span>
      </div>

      {sale.total !== undefined && (
        <div className="dialog-summary dialog-summary--single">
          <div className="dialog-summary__item">
            <div className="dialog-summary__label">Document total</div>
            <div className="dialog-summary__value">{money(sale.total)}</div>
          </div>
          <div className="dialog-summary__item">
            <div className="dialog-summary__label">Customer</div>
            <div className="dialog-summary__value">{sale.customerName}</div>
          </div>
        </div>
      )}

      {error && (
        <div className="dialog-callout" role="alert">
          {error}
        </div>
      )}

      <form id="void-sale-form" onSubmit={handleSubmit} className="dialog-form-stack">
        <GlassTextarea
          label="Void reason (required)"
          hint={`${reason.length}/160`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={3}
          maxLength={160}
          rows={3}
          required
        />
      </form>
    </GlassDialog>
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
  const toast = useToast();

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

  const fetchSaleDetail = useCallback(
    async (receiptNo: string) => {
      setDetailLoading(true);
      try {
        const detail = await apiGet<SaleDetail>(`/api/sales/${receiptNo}`);
        setSelectedSale(detail);
      } catch (err) {
        setSelectedSale(null);
        toast.error(
          err instanceof Error ? err.message : "Could not load sale details.",
          "Sale details",
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [toast],
  );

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
      toast.success("Changes saved.", "Document updated");
      void refetch();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save edits.",
        "Save failed",
      );
      throw err;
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
      toast.success("Document voided and stock restored.", "Document voided");
      void refetch();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not void document.",
        "Void failed",
      );
    } finally {
      setVoidLoading(false);
    }
  };

  if (isLoading) {
    return (
      <Shell maxWidth="xl" padding="md">
        <PageHeader title={title} />
        <GlassCard padding="md">
          <span className="sr-only">Loading {title.toLowerCase()}…</span>
          <SkeletonTable rows={7} columns={6} />
        </GlassCard>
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
    totalCount: 0,
    openCount: 0,
    overdueCount: 0,
    paidCount: 0,
    voidedCount: 0,
    balanceDueTotal: 0,
    netTotal: 0,
    voidedTotal: 0,
  };
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title={title}
        subtitle={`${summary.totalCount} documents · ${money(summary.netTotal)} net`}
        actions={
          <GlassButton
            variant="secondary"
            icon="refresh"
            onClick={() => refetch()}
          >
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
            startIcon="search"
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
          <GlassDateInput
            label="From"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
          />
          <GlassDateInput
            label="To"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="summary-strip" aria-label="Document summary">
          <GlassBadge tone="neutral" plain>
            {summary.totalCount} total
          </GlassBadge>
          <GlassBadge tone="info" plain>
            {money(summary.netTotal)} net
          </GlassBadge>
          <GlassBadge tone="warning" plain>
            {summary.openCount} open
          </GlassBadge>
          <GlassBadge tone="danger" plain>
            {summary.overdueCount} overdue
          </GlassBadge>
          <GlassBadge tone="neutral" plain>
            {summary.voidedCount} voided
          </GlassBadge>
        </div>

        <GlassTable caption={title}>
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Receipt No.</GlassTableHeader>
              <GlassTableHeader>Date</GlassTableHeader>
              <GlassTableHeader>Doc Date</GlassTableHeader>
              <GlassTableHeader>Customer</GlassTableHeader>
              <GlassTableHeader>User</GlassTableHeader>
              <GlassTableHeader numeric>Subtotal</GlassTableHeader>
              <GlassTableHeader numeric>Discount</GlassTableHeader>
              <GlassTableHeader numeric>Total</GlassTableHeader>
              <GlassTableHeader>Method</GlassTableHeader>
              <GlassTableHeader>Status</GlassTableHeader>
              <GlassTableHeader>Doc Type</GlassTableHeader>
              <GlassTableHeader numeric>Balance</GlassTableHeader>
              <GlassTableHeader>Payment</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((row: SaleRow) => {
              const voided = row.status.toLowerCase().includes("voided");
              return (
                <GlassTableRow key={row.receiptNo}>
                  <GlassTableCell>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => fetchSaleDetail(row.receiptNo)}
                    >
                      {row.receiptNo}
                    </button>
                  </GlassTableCell>
                  <GlassTableCell>{row.date}</GlassTableCell>
                  <GlassTableCell>{row.docDate}</GlassTableCell>
                  <GlassTableCell>{row.customerName}</GlassTableCell>
                  <GlassTableCell>{row.userName}</GlassTableCell>
                  <GlassTableCell numeric>{row.subtotal.toFixed(2)}</GlassTableCell>
                  <GlassTableCell numeric>{row.discount.toFixed(2)}</GlassTableCell>
                  <GlassTableCell numeric>{row.total.toFixed(2)}</GlassTableCell>
                  <GlassTableCell>{row.paymentMethod || "—"}</GlassTableCell>
                  <GlassTableCell>
                    <GlassBadge tone={voided ? "danger" : "success"}>
                      {row.status}
                    </GlassBadge>
                  </GlassTableCell>
                  <GlassTableCell>{row.docType}</GlassTableCell>
                  <GlassTableCell numeric>{row.balanceDue.toFixed(2)}</GlassTableCell>
                  <GlassTableCell>
                    <GlassBadge
                      tone={
                        voided
                          ? "neutral"
                          : row.paymentStatus === "Paid"
                            ? "success"
                            : row.paymentStatus === "Overdue"
                              ? "danger"
                              : "warning"
                      }
                    >
                      {row.paymentStatus}
                    </GlassBadge>
                  </GlassTableCell>
                </GlassTableRow>
              );
            })}
          </GlassTableBody>
        </GlassTable>
        {rows.length === 0 && <div className="empty">No documents found.</div>}
      </GlassCard>

      <Pagination
        page={page}
        pageCount={pageCount}
        total={total}
        shown={rows.length}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZES}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        itemLabel={title.toLowerCase()}
      />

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
