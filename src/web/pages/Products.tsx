import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";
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

export default function ProductsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [stock, setStock] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);

  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (category) params.set("category", category);
  if (brand) params.set("brand", brand);
  if (stock !== "all") params.set("stock", stock);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));

  const queryKey = ["products", params.toString()];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKey,
    queryFn: () => apiGet<ProductsResponse>(`/api/products?${params.toString()}`),
  });

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setPage(1);
  }, []);

  if (isLoading) {
    return (
      <Shell maxWidth="md" padding="md">
        <div className="loading">Loading products…</div>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell maxWidth="md" padding="md">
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

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Pricelist"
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
            placeholder="SKU, name, category, brand, models…"
            value={query}
            onChange={handleSearch}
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
              onClick={() => {
                setStock("attention");
                setPage(1);
              }}
            >
              Attention Only
            </GlassButton>
          )}
        </div>

        <GlassTable caption="Product catalogue">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>SKU</GlassTableHeader>
              <GlassTableHeader>Name</GlassTableHeader>
              <GlassTableHeader>Category</GlassTableHeader>
              <GlassTableHeader>Brand</GlassTableHeader>
              <GlassTableHeader>Models</GlassTableHeader>
              <GlassTableHeader>Price</GlassTableHeader>
              <GlassTableHeader>Qty</GlassTableHeader>
              <GlassTableHeader>Reorder</GlassTableHeader>
              <GlassTableHeader>Status</GlassTableHeader>
              {isAdmin && <GlassTableHeader>Cost</GlassTableHeader>}
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((product: Product) => (
              <GlassTableRow key={product.sku}>
                <GlassTableCell>{product.sku}</GlassTableCell>
                <GlassTableCell>{product.name}</GlassTableCell>
                <GlassTableCell>{product.category}</GlassTableCell>
                <GlassTableCell>{product.brand}</GlassTableCell>
                <GlassTableCell>{product.models}</GlassTableCell>
                <GlassTableCell>{product.sellingPrice.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{product.quantity}</GlassTableCell>
                <GlassTableCell>{product.reorderLevel}</GlassTableCell>
                <GlassTableCell>
                  {!product.active
                    ? "Inactive"
                    : product.quantity <= 0
                      ? "Out of stock"
                      : product.quantity <= product.reorderLevel
                        ? "Low"
                        : "In stock"}
                </GlassTableCell>
                {isAdmin && (
                  <GlassTableCell>
                    {product.costPrice?.toFixed(2) ?? "—"}
                  </GlassTableCell>
                )}
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} products</div>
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
    </Shell>
  );
}
