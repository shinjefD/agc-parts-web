import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../api";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassTextarea } from "../components/GlassTextarea";
import { GlassButton } from "../components/GlassButton";
import { GlassBadge } from "../components/GlassBadge";
import { GlassDialog } from "../components/GlassDialog";
import { SkeletonTable } from "../components/Skeleton";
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

const money = (v: number) =>
  v.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

interface DialogState {
  type: "receive" | "adjust" | null;
  sku: string;
}

export default function StocksPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const toast = useToast();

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
  const [showLoading, setShowLoading] = useState(false);
  const loadingStartRef = useRef<number | null>(null);
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Minimum perceptible loading time so the refresh animation is
  // visible to human eyes even when the API responds instantly.
  const MIN_REFRESH_MS = 1000;

  const { data, isLoading, refetch, isFetching } = useQuery<MovementsResponse>({
    queryKey: ["stock-movements"],
    queryFn: () => apiGet<MovementsResponse>("/api/stock/movements"),
  });

  // Combined loading state: initial load or manual refresh.
  const isDataLoading = isFetching || showLoading;

  // Guarantee the loading skeleton is visible for at least MIN_REFRESH_MS.
  useEffect(() => {
    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }

    if (isDataLoading) {
      loadingStartRef.current = Date.now();
      loadingTimerRef.current = setTimeout(() => setShowLoading(true), 150);
    } else {
      if (loadingStartRef.current) {
        const elapsed = Date.now() - loadingStartRef.current;
        const remaining = Math.max(0, MIN_REFRESH_MS - elapsed);
        loadingTimerRef.current = setTimeout(() => {
          setShowLoading(false);
          loadingStartRef.current = null;
        }, remaining);
      } else {
        setShowLoading(false);
      }
    }
  }, [isDataLoading]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<{
          rows: Array<{
            sku: string;
            name: string;
            onHand?: number;
            quantity?: number;
            active: boolean;
          }>;
        }>(`/api/products?page=1&pageSize=500`);
        if (!cancelled) {
          setProducts(
            data.rows.map((p) => ({
              sku: p.sku,
              name: p.name,
              onHand: Number(p.onHand ?? p.quantity ?? 0),
              active: p.active,
            })),
          );
        }
      } catch {
        // Ignore; pickers will be empty
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const closeDialog = () => setDialog({ type: null, sku: "" });

  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    setReceiveError("");
    setReceiveSubmitting(true);
    try {
      const result = await apiPost<{
        id: string;
        qty: number;
        unitCost: number;
        supplier: string;
      }>("/api/stock/receive", {
        clientRequestId: crypto.randomUUID(),
        sku: receiveSku.toUpperCase(),
        qty: Number(receiveQty),
        unitCost: Number(receiveUnitCost),
        supplier: receiveSupplier.trim(),
      });
      if (result.id) {
        closeDialog();
        setReceiveSku("");
        setReceiveQty("");
        setReceiveUnitCost("");
        setReceiveSupplier("");
        toast.success("Stock received.", "Delivery recorded");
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
      const result = await apiPost<{
        id: string;
        qtyChange: number;
        reason: string;
      }>("/api/stock/adjust", {
        clientRequestId: crypto.randomUUID(),
        sku: adjustSku.toUpperCase(),
        qtyChange: Number(adjustQtyChange),
        reason: adjustReason.trim(),
      });
      if (result.id) {
        closeDialog();
        setAdjustSku("");
        setAdjustQtyChange("");
        setAdjustReason("");
        toast.success("Stock adjusted.", "Adjustment recorded");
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
    setReceiveError("");
    setReceiveSku(sku);
    setDialog({ type: "receive", sku });
  };

  const openAdjust = (sku = "") => {
    setAdjustError("");
    setAdjustSku(sku);
    setDialog({ type: "adjust", sku });
  };

  const rows = data?.movements ?? [];

  const suggestionsFor = (value: string) => {
    const needle = value.trim().toUpperCase();
    const matches = needle
      ? products.filter(
          (p) =>
            p.sku.toUpperCase().includes(needle) ||
            p.name.toUpperCase().includes(needle),
        )
      : products;
    return matches.slice(0, 8);
  };

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Stock Movements"
        subtitle="Newest 80 deliveries and adjustments"
        actions={
          <>
            {isAdmin && (
              <>
                <GlassButton
                  variant="primary"
                  icon="plus"
                  onClick={() => openReceive()}
                >
                  Receive Stock
                </GlassButton>
                <GlassButton
                  variant="secondary"
                  icon="edit"
                  onClick={() => openAdjust()}
                >
                  Adjust Stock
                </GlassButton>
              </>
            )}
            <GlassButton
              variant="secondary"
              icon="refresh"
              onClick={() => refetch()}
              disabled={isDataLoading}
            >
              Refresh
            </GlassButton>
          </>
        }
      />

      <GlassCard padding="md">
        <p className="hint hint--flush">
          Shows the newest 80 deliveries and adjustments.{" "}
          {!isAdmin && "Inactive part names are hidden."}
        </p>

        {isDataLoading ? (
          <>
            <span className="sr-only">Loading stock movements…</span>
            <SkeletonTable rows={7} columns={6} />
          </>
        ) : (
          <GlassTable caption="Stock movements ledger" className="card-rows">
            <GlassTableHead>
              <GlassTableRow>
                <GlassTableHeader>Date</GlassTableHeader>
                <GlassTableHeader>SKU</GlassTableHeader>
                <GlassTableHeader>Part</GlassTableHeader>
                <GlassTableHeader>Type</GlassTableHeader>
                <GlassTableHeader numeric>Qty</GlassTableHeader>
                <GlassTableHeader>Detail</GlassTableHeader>
                <GlassTableHeader>User</GlassTableHeader>
                {isAdmin && <GlassTableHeader>Action</GlassTableHeader>}
              </GlassTableRow>
            </GlassTableHead>
            <GlassTableBody>
              {rows.map((row: Movement) => (
                <GlassTableRow key={`${row.id}-${row.dateKey}`}>
                  <GlassTableCell label="Date">{row.date}</GlassTableCell>
                  <GlassTableCell label="SKU">{row.sku}</GlassTableCell>
                  <GlassTableCell label="Part">{row.name}</GlassTableCell>
                  <GlassTableCell label="Type">
                    <GlassBadge
                      tone={row.type === "Delivery" ? "info" : "warning"}
                    >
                      {row.type}
                    </GlassBadge>
                  </GlassTableCell>
                  <GlassTableCell numeric label="Qty">{row.quantity}</GlassTableCell>
                  <GlassTableCell label="Detail">{row.detail}</GlassTableCell>
                  <GlassTableCell label="User">{row.userName}</GlassTableCell>
                  {isAdmin && (
                    <GlassTableCell label="Action">
                      <div className="row-actions">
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
                      </div>
                    </GlassTableCell>
                  )}
                </GlassTableRow>
              ))}
            </GlassTableBody>
          </GlassTable>
        )}

        {!isLoading && rows.length === 0 && (
          <div className="empty">No stock movements.</div>
        )}
      </GlassCard>

      {dialog.type === "receive" && (
        <GlassDialog
          title="Receive Stock"
          subtitle="Record a supplier delivery. Cost price is unchanged."
          icon="box"
          size="md"
          onClose={closeDialog}
          closeLabel="Close receive stock dialog"
          footer={
            <>
              <GlassButton
                variant="secondary"
                onClick={closeDialog}
                disabled={receiveSubmitting}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                form="receive-stock-form"
                icon="plus"
                isLoading={receiveSubmitting}
              >
                {receiveSubmitting ? "Receiving…" : "Receive Stock"}
              </GlassButton>
            </>
          }
        >
          {receiveError && (
            <div className="dialog-callout" role="alert">
              {receiveError}
            </div>
          )}
          <form
            id="receive-stock-form"
            onSubmit={handleSubmitReceive}
            className="dialog-form-stack"
          >
            <GlassInput
              label="SKU"
              value={receiveSku}
              onChange={(e) => setReceiveSku(e.target.value.toUpperCase())}
              required
            />
            {receiveSku.trim() && products.length > 0 && (
              <div className="suggestion-list" role="listbox" aria-label="Product suggestions">
                {suggestionsFor(receiveSku).map((p) => (
                  <button
                    type="button"
                    key={p.sku}
                    className="suggestion"
                    onClick={() => {
                      setReceiveSku(p.sku);
                      setReceiveUnitCost("");
                    }}
                  >
                    <span className="suggestion__title">{p.name}</span>
                    <span className="suggestion__meta">
                      {p.sku} · On hand: {p.onHand}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="field-row field-row--2">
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
                currency="₱"
              />
            </div>
            {receiveQty.trim() && receiveUnitCost.trim() && (
              <div className="summary-row">
                <span className="summary-row__label">Total cost</span>
                <span className="summary-row__value">
                  {money(Number(receiveQty) * Number(receiveUnitCost))}
                </span>
              </div>
            )}
            <GlassInput
              label="Supplier"
              value={receiveSupplier}
              onChange={(e) => setReceiveSupplier(e.target.value)}
              required
              maxLength={100}
            />
          </form>
        </GlassDialog>
      )}

      {dialog.type === "adjust" && (
        <GlassDialog
          title="Adjust Stock"
          subtitle="Use a negative number to reduce stock."
          icon="edit"
          tone="warning"
          size="md"
          onClose={closeDialog}
          closeLabel="Close adjust stock dialog"
          footer={
            <>
              <GlassButton
                variant="secondary"
                onClick={closeDialog}
                disabled={adjustSubmitting}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                form="adjust-stock-form"
                icon="check"
                isLoading={adjustSubmitting}
              >
                {adjustSubmitting ? "Adjusting…" : "Adjust Stock"}
              </GlassButton>
            </>
          }
        >
          {adjustError && (
            <div className="dialog-callout" role="alert">
              {adjustError}
            </div>
          )}
          <form
            id="adjust-stock-form"
            onSubmit={handleSubmitAdjust}
            className="dialog-form-stack"
          >
            <GlassInput
              label="SKU"
              value={adjustSku}
              onChange={(e) => setAdjustSku(e.target.value.toUpperCase())}
              required
            />
            {adjustSku.trim() && products.length > 0 && (
              <div className="suggestion-list" role="listbox" aria-label="Product suggestions">
                {suggestionsFor(adjustSku).map((p) => (
                  <button
                    type="button"
                    key={p.sku}
                    className="suggestion"
                    onClick={() => setAdjustSku(p.sku)}
                  >
                    <span className="suggestion__title">{p.name}</span>
                    <span className="suggestion__meta">
                      {p.sku} · On hand: {p.onHand}
                    </span>
                  </button>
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
            <GlassTextarea
              label="Reason (3–160 chars)"
              hint={`${adjustReason.length}/160`}
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              required
              minLength={3}
              maxLength={160}
              rows={3}
            />
          </form>
        </GlassDialog>
      )}
    </Shell>
  );
}
