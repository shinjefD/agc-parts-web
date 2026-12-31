import { useState, useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassButton } from "../components/GlassButton";
import { GlassBadge } from "../components/GlassBadge";
import { Pagination } from "../components/Pagination";
import { SkeletonTable } from "../components/Skeleton";
import {
  GlassTable,
  GlassTableHead,
  GlassTableRow,
  GlassTableHeader,
  GlassTableBody,
  GlassTableCell,
} from "../components/GlassTable";
import { PageHeader } from "../components/Shell";

interface Product {
  sku: string;
  name: string;
  category: string;
  brand: string;
  models: string;
  sellingPrice: number;
  quantity: number;
  reorderLevel: number;
  active: boolean;
  costPrice?: number;
}

interface ProductsResponse {
  rows: Product[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  categories: string[];
  brands: string[];
}

const PAGE_SIZES = [30, 50];

const money = (v: number) =>
  v.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

const ALL_SORT_COLUMNS: Array<{ key: string; label: string }> = [
  { key: "sku", label: "SKU" },
  { key: "name", label: "Name" },
  { key: "category", label: "Category" },
  { key: "sellingPrice", label: "Price" },
  { key: "quantity", label: "Qty" },
  { key: "reorderLevel", label: "Reorder" },
  { key: "status", label: "Status" },
];

const ADMIN_SORT_COLUMNS = [
  ...ALL_SORT_COLUMNS,
  { key: "costPrice", label: "Cost" },
  { key: "margin", label: "Margin" },
];

function sortIndicator(active: boolean, dir: "asc" | "desc") {
  if (!active) return null;
  return (
    <span className="sort-indicator" aria-hidden="true">
      {dir === "asc" ? "▲" : "▼"}
    </span>
  );
}

export default function ProductsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [stock, setStock] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showLoading, setShowLoading] = useState(false);
  const loadingStartRef = useRef<number | null>(null);
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Minimum perceptible loading time so the refresh animation is
  // visible to human eyes even when the API responds instantly.
  const MIN_REFRESH_MS = 1000;

  const allowedSorts = isAdmin
    ? ADMIN_SORT_COLUMNS.map((c) => c.key)
    : ALL_SORT_COLUMNS.map((c) => c.key);
  const validSort = allowedSorts.includes(sortBy) ? sortBy : "";

  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (category) params.set("category", category);
  if (brand) params.set("brand", brand);
  if (stock !== "all") params.set("stock", stock);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  if (validSort) {
    params.set("sortBy", validSort);
    params.set("sortDir", sortDir);
  }

  const queryKey = ["products", params.toString()];

  const { data, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () =>
      apiGet<ProductsResponse>(`/api/products?${params.toString()}`),
  });

  // Combined loading state: initial load, filter change, or manual refresh.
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
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setPage(1), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
  }, []);

  const handleSort = useCallback(
    (key: string) => {
      if (!allowedSorts.includes(key)) return;
      setSortDir(sortBy === key && sortDir === "asc" ? "desc" : "asc");
      setSortBy(key);
    },
    [allowedSorts, sortBy, sortDir],
  );

  if (isDataLoading) {
    return (
      <Shell maxWidth="xl" padding="md">
        <PageHeader title="Pricelist" />
        <GlassCard padding="md">
          <span className="sr-only">Loading products…</span>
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
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  const statusLabel = (p: Product) => {
    if (!p.active) return "Inactive";
    if (p.quantity <= 0) return "Out of stock";
    if (p.quantity <= p.reorderLevel) return "Low";
    return "In stock";
  };

  const statusTone = (p: Product) => {
    if (!p.active) return "neutral" as const;
    if (p.quantity <= 0) return "danger" as const;
    if (p.quantity <= p.reorderLevel) return "warning" as const;
    return "success" as const;
  };

  const marginPct = (p: Product) => {
    if (!isAdmin || !p.costPrice || p.costPrice <= 0) return null;
    return ((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100;
  };

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Pricelist"
        subtitle={`${total.toLocaleString("en-PH")} parts`}
        actions={
          <GlassButton
            variant="secondary"
            icon="refresh"
            onClick={() => refetch()}
            disabled={isDataLoading}
          >
            Refresh
          </GlassButton>
        }
      />

      <GlassCard padding="md">
        <div className="filter-bar">
          <GlassInput
            label="Search"
            placeholder="SKU, name, category, brand, models…"
            value={query}
            onChange={handleSearch}
            startIcon="search"
          />
          <GlassSelect
            label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            {data?.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </GlassSelect>
          <GlassSelect
            label="Brand"
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Brands</option>
            {data?.brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </GlassSelect>
          <GlassSelect
            label="Stock"
            value={stock}
            onChange={(e) => {
              setStock(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Stock</option>
            <option value="attention">At or Below Reorder</option>
            <option value="out">Out of Stock</option>
            <option value="available">Available</option>
          </GlassSelect>
          {!isAdmin && (
            <GlassButton
              variant="secondary"
              icon="filter"
              onClick={() => {
                setStock("attention");
                setPage(1);
              }}
            >
              Attention Only
            </GlassButton>
          )}
        </div>

        <GlassTable caption="Product catalogue" className="card-rows">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader
                className="sortable"
                onClick={() => handleSort("sku")}
              >
                SKU{sortIndicator(sortBy === "sku", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                className="sortable"
                onClick={() => handleSort("name")}
              >
                Name{sortIndicator(sortBy === "name", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                className="sortable"
                onClick={() => handleSort("category")}
              >
                Category{sortIndicator(sortBy === "category", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                className="sortable"
                onClick={() => handleSort("brand")}
              >
                Brand{sortIndicator(sortBy === "brand", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader>Models</GlassTableHeader>
              <GlassTableHeader
                numeric
                className="sortable"
                onClick={() => handleSort("sellingPrice")}
              >
                Price{sortIndicator(sortBy === "sellingPrice", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                numeric
                className="sortable"
                onClick={() => handleSort("quantity")}
              >
                Qty{sortIndicator(sortBy === "quantity", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                numeric
                className="sortable"
                onClick={() => handleSort("reorderLevel")}
              >
                Reorder{sortIndicator(sortBy === "reorderLevel", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                className="sortable"
                onClick={() => handleSort("status")}
              >
                Status{sortIndicator(sortBy === "status", sortDir)}
              </GlassTableHeader>
              {isAdmin && (
                <>
                  <GlassTableHeader
                    numeric
                    className="sortable"
                    onClick={() => handleSort("costPrice")}
                  >
                    Cost{sortIndicator(sortBy === "costPrice", sortDir)}
                  </GlassTableHeader>
                  <GlassTableHeader
                    numeric
                    className="sortable"
                    onClick={() => handleSort("margin")}
                  >
                    Margin{sortIndicator(sortBy === "margin", sortDir)}
                  </GlassTableHeader>
                </>
              )}
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((product: Product) => (
              <GlassTableRow key={product.sku}>
                <GlassTableCell label="SKU">{product.sku}</GlassTableCell>
                <GlassTableCell label="Name">{product.name}</GlassTableCell>
                <GlassTableCell label="Category">{product.category}</GlassTableCell>
                <GlassTableCell label="Brand">{product.brand}</GlassTableCell>
                <GlassTableCell label="Models">{product.models}</GlassTableCell>
                <GlassTableCell numeric label="Price">{money(product.sellingPrice)}</GlassTableCell>
                <GlassTableCell numeric label="Qty">{product.quantity}</GlassTableCell>
                <GlassTableCell numeric label="Reorder">{product.reorderLevel}</GlassTableCell>
                <GlassTableCell label="Status">
                  <GlassBadge tone={statusTone(product)}>
                    {statusLabel(product)}
                  </GlassBadge>
                </GlassTableCell>
                {isAdmin && (
                  <>
                    <GlassTableCell numeric label="Cost">
                      {product.costPrice !== null && product.costPrice !== undefined
                        ? money(product.costPrice)
                        : "—"}
                    </GlassTableCell>
                    <GlassTableCell numeric label="Margin">
                      {marginPct(product) !== null
                        ? `${marginPct(product)!.toFixed(1)}%`
                        : "—"}
                    </GlassTableCell>
                  </>
                )}
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
        {rows.length === 0 && <div className="empty">No products found.</div>}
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
        itemLabel="products"
      />
    </Shell>
  );
}
