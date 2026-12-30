import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";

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
      <div className="shell">
        <div className="loading">Loading products…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="shell">
        <div className="error">Error: {(error as Error).message}</div>
        <button onClick={() => refetch()}>Retry</button>
      </div>
    );
  }

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <div className="shell">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h1>Pricelist</h1>
        <button className="secondary" onClick={() => refetch()}>Refresh</button>
      </div>

      <div className="filter-bar">
        <input
          type="text"
          placeholder="Search SKU, name, category, brand, models…"
          value={query}
          onChange={handleSearch}
        />
        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">All Categories</option>
          {data?.categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1); }}>
          <option value="">All Brands</option>
          {data?.brands.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
        <select value={stock} onChange={(e) => { setStock(e.target.value); setPage(1); }}>
          <option value="all">All Stock</option>
          <option value="attention">At or Below Reorder</option>
          <option value="out">Out of Stock</option>
          <option value="available">Available</option>
        </select>
        {!isAdmin && (
          <button
            className="secondary"
            onClick={() => {
              setStock("attention");
              setPage(1);
            }}
          >
            Attention Only
          </button>
        )}
      </div>

      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Name</th>
            <th>Category</th>
            <th>Brand</th>
            <th>Models</th>
            <th>Price</th>
            <th>Qty</th>
            <th>Reorder</th>
            <th>Status</th>
            {isAdmin && <th>Cost</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((product: Product) => (
            <tr key={product.sku}>
              <td>{product.sku}</td>
              <td>{product.name}</td>
              <td>{product.category}</td>
              <td>{product.brand}</td>
              <td>{product.models}</td>
              <td>{product.sellingPrice.toFixed(2)}</td>
              <td>{product.quantity}</td>
              <td>{product.reorderLevel}</td>
              <td>
                {!product.active ? "Inactive" : product.quantity <= 0 ? "Out of stock" : product.quantity <= product.reorderLevel ? "Low" : "In stock"}
              </td>
              {isAdmin && <td>{product.costPrice?.toFixed(2) ?? "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} products</div>
        <div>
          <label>Page size: </label>
          <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
            {PAGE_SIZES.map((ps) => (
              <option key={ps} value={ps}>{ps}</option>
            ))}
          </select>
        </div>
        <div>
          Page {page} of {pageCount}
          <button
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Prev
          </button>
          <button
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
