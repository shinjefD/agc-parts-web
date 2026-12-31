import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../api";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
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

interface Movement {
  id: string;
  date: string;
  dateKey: string;
  sku: string;
  name: string;
  type: string;
  quantity: number;
  detail: string;
  userName: string;
}

interface MovementsResponse {
  movements: Movement[];
}

interface ProductOption {
  sku: string;
  name: string;
  onHand: number;
  active: boolean;
}

interface DialogState {
  type: "receive" | "adjust" | null;
  sku: string;
}

export default function StocksPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [dialog, setDialog] = useState<DialogState>({ type: null, sku: "" });
  const [receiveError, setReceiveError] = useState("");
  const [receiveSubmitting, setReceiveSubmitting] = useState(false);
  const [receiveSku, setReceiveSku] = useState("");
  const [receiveQty, setReceiveQty] = useState("");
  const [receiveUnitCost, setReceiveUnitCost] = useState("");
  const [receiveSupplier, setReceiveSupplier] = useState("");

  const [adjustError, setAdjustError] = useState("");
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustSku, setAdjustSku] = useState("");
  const [adjustQtyChange, setAdjustQtyChange] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const [products, setProducts] = useState<ProductOption[]>([]);

  const { data, refetch } = useQuery<MovementsResponse>({
    queryKey: ["stock-movements"],
    queryFn: () => apiGet<MovementsResponse>("/api/stock/movements"),
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<{ rows: ProductOption[] }>(
          `/api/products?page=1&pageSize=500`
        );
        if (!cancelled) setProducts(data.rows);
      } catch {
        // Ignore; pickers will be empty
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    setReceiveError("");
    setReceiveSubmitting(true);
    try {
      const result = await apiPost<{ id: string; qty: number; unitCost: number; supplier: string }>(
        "/api/stock/receive",
        {
          clientRequestId: crypto.randomUUID(),
          sku: receiveSku.toUpperCase(),
          qty: Number(receiveQty),
          unitCost: Number(receiveUnitCost),
          supplier: receiveSupplier.trim(),
        },
      );
      if (result.id) {
        setDialog({ type: null, sku: "" });
        setReceiveSku("");
        setReceiveQty("");
        setReceiveUnitCost("");
        setReceiveSupplier("");
        refetch();
      }
    } catch (err) {
      setReceiveError(
        err instanceof Error ? err.message : "Could not receive stock.",
      );
    } finally {
      setReceiveSubmitting(false);
    }
  };

  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError("");
    setAdjustSubmitting(true);
    try {
      const result = await apiPost<{ id: string; qtyChange: number; reason: string }>(
        "/api/stock/adjust",
        {
          clientRequestId: crypto.randomUUID(),
          sku: adjustSku.toUpperCase(),
          qtyChange: Number(adjustQtyChange),
          reason: adjustReason.trim(),
        },
      );
      if (result.id) {
        setDialog({ type: null, sku: "" });
        setAdjustSku("");
        setAdjustQtyChange("");
        setAdjustReason("");
        refetch();
      }
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Could not adjust stock.",
      );
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const openReceive = (sku = "") => {
    setReceiveSku(sku);
    setDialog({ type: "receive", sku });
  };

  const openAdjust = (sku = "") => {
    setAdjustSku(sku);
    setDialog({ type: "adjust", sku });
  };

  const rows = data?.movements ?? [];

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Stock Movements"
        actions={
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {isAdmin && (
              <>
                <GlassButton variant="secondary" onClick={() => openReceive()}>
                  Receive Stock
                </GlassButton>
                <GlassButton variant="secondary" onClick={() => openAdjust()}>
                  Adjust Stock
                </GlassButton>
              </>
            )}
            <GlassButton variant="secondary" onClick={() => refetch()}>
              Refresh
            </GlassButton>
          </div>
        }
      />

      <GlassCard padding="md">
        <p className="hint">
          Shows the newest 80 deliveries and adjustments.{" "}
          {!isAdmin && "Inactive part names are hidden."}
        </p>

        <GlassTable caption="Stock movements ledger">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Date</GlassTableHeader>
              <GlassTableHeader>SKU</GlassTableHeader>
              <GlassTableHeader>Part</GlassTableHeader>
              <GlassTableHeader>Type</GlassTableHeader>
              <GlassTableHeader>Qty</GlassTableHeader>
              <GlassTableHeader>Detail</GlassTableHeader>
              <GlassTableHeader>User</GlassTableHeader>
              {isAdmin && <GlassTableHeader>Action</GlassTableHeader>}
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((row: Movement) => (
              <GlassTableRow key={`${row.id}-${row.dateKey}`}>
                <GlassTableCell>{row.date}</GlassTableCell>
                <GlassTableCell>{row.sku}</GlassTableCell>
                <GlassTableCell>{row.name}</GlassTableCell>
                <GlassTableCell>{row.type}</GlassTableCell>
                <GlassTableCell style={{ textAlign: "right" }}>
                  {row.quantity}
                </GlassTableCell>
                <GlassTableCell>{row.detail}</GlassTableCell>
                <GlassTableCell>{row.userName}</GlassTableCell>
                {isAdmin && (
                  <GlassTableCell style={{ display: "flex", gap: "0.25rem" }}>
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      onClick={() => openAdjust(row.sku)}
                    >
                      Adjust
                    </GlassButton>
                    {row.type === "Delivery" && (
                      <GlassButton
                        variant="secondary"
                        size="sm"
                        onClick={() => openReceive(row.sku)}
                      >
                        Receive
                      </GlassButton>
                    )}
                  </GlassTableCell>
                )}
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>

        {rows.length === 0 && (
          <div className="empty">No stock movements.</div>
        )}
      </GlassCard>

      {/* Receive Stock Dialog */}
      {dialog.type === "receive" && (
        <div className="dialog-overlay" onClick={() => setDialog({ type: null, sku: "" })}>
          <GlassCard padding="lg" style={{ width: "420px", maxWidth: "90vw" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 1rem", fontSize: "1.125rem" }}>Receive Stock</h2>
            {receiveError && <div className="error" style={{ marginBottom: "0.75rem" }}>{receiveError}</div>}
            <form onSubmit={handleSubmitReceive}>
              <GlassInput
                label="SKU"
                value={receiveSku}
                onChange={(e) => setReceiveSku(e.target.value.toUpperCase())}
                required
              />
              {products.length > 0 && (
                <div style={{ maxHeight: "160px", overflowY: "auto", marginBottom: "0.75rem", border: "1px solid var(--glass-border)", borderRadius: "0.375rem" }}>
                  {products.slice(0, 8).map((p) => (
                    <div
                      key={p.sku}
                      onClick={() => {
                        setReceiveSku(p.sku);
                        setReceiveUnitCost("");
                      }}
                      style={{ padding: "0.5rem 0.75rem", fontSize: "0.875rem", cursor: "pointer", borderBottom: "1px solid var(--border-subtle)" }}
                    >
                      <div style={{ fontWeight: "500" }}>{p.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-3)" }}>
                        {p.sku} · On hand: {p.onHand}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <GlassInput
                label="Quantity (1–10,000)"
                type="number"
                min="1"
                max="10000"
                value={receiveQty}
                onChange={(e) => setReceiveQty(e.target.value)}
                required
              />
              <GlassInput
                label="Unit Cost (PHP)"
                type="number"
                step="0.01"
                min="0.01"
                value={receiveUnitCost}
                onChange={(e) => setReceiveUnitCost(e.target.value)}
                required
              />
              <GlassInput
                label="Supplier"
                value={receiveSupplier}
                onChange={(e) => setReceiveSupplier(e.target.value)}
                required
                maxLength={100}
              />
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <GlassButton variant="secondary" onClick={() => setDialog({ type: null, sku: "" })} disabled={receiveSubmitting}>
                  Cancel
                </GlassButton>
                <button type="submit" disabled={receiveSubmitting} style={{ width: "110px" }}>
                  {receiveSubmitting ? "Receiving…" : "Receive Stock"}
                </button>
              </div>
            </form>
          </GlassCard>
        </div>
      )}

      {/* Adjust Stock Dialog */}
      {dialog.type === "adjust" && (
        <div className="dialog-overlay" onClick={() => setDialog({ type: null, sku: "" })}>
          <GlassCard padding="lg" style={{ width: "420px", maxWidth: "90vw" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 1rem", fontSize: "1.125rem" }}>Adjust Stock</h2>
            {adjustError && <div className="error" style={{ marginBottom: "0.75rem" }}>{adjustError}</div>}
            <form onSubmit={handleSubmitAdjust}>
              <GlassInput
                label="SKU"
                value={adjustSku}
                onChange={(e) => setAdjustSku(e.target.value.toUpperCase())}
                required
              />
              {products.length > 0 && (
                <div style={{ maxHeight: "160px", overflowY: "auto", marginBottom: "0.75rem", border: "1px solid var(--glass-border)", borderRadius: "0.375rem" }}>
                  {products.slice(0, 8).map((p) => (
                    <div
                      key={p.sku}
                      onClick={() => setAdjustSku(p.sku)}
                      style={{ padding: "0.5rem 0.75rem", fontSize: "0.875rem", cursor: "pointer", borderBottom: "1px solid var(--border-subtle)" }}
                    >
                      <div style={{ fontWeight: "500" }}>{p.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-3)" }}>
                        {p.sku} · On hand: {p.onHand}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <GlassInput
                label="Quantity Change (-10,000 to 10,000)"
                type="number"
                step="1"
                value={adjustQtyChange}
                onChange={(e) => setAdjustQtyChange(e.target.value)}
                required
              />
              <GlassInput
                label="Reason (3–160 chars)"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                required
                maxLength={160}
              />
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <GlassButton variant="secondary" onClick={() => setDialog({ type: null, sku: "" })} disabled={adjustSubmitting}>
                  Cancel
                </GlassButton>
                <button type="submit" disabled={adjustSubmitting} style={{ width: "110px" }}>
                  {adjustSubmitting ? "Adjusting…" : "Adjust Stock"}
                </button>
              </div>
            </form>
          </GlassCard>
        </div>
      )}
    </Shell>
  );
}
