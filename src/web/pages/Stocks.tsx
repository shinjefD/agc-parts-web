import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";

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

export default function StocksPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const { data, isLoading, error, refetch } = useQuery<MovementsResponse>({
    queryKey: ["stock-movements"],
    queryFn: () => apiGet<MovementsResponse>("/api/stock/movements"),
  });

  if (isLoading) {
    return (
      <div className="shell">
        <div className="loading">Loading stock movements…</div>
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

  const rows = data?.movements ?? [];

  return (
    <div className="shell">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h1>Stock Movements</h1>
        <button className="secondary" onClick={() => refetch()}>Refresh</button>
      </div>

      <p style={{ fontSize: "0.875rem", color: "#64748b" }}>
        Shows the newest 80 deliveries and adjustments.{" "}
        {!isAdmin && "Inactive part names are hidden."}
      </p>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>SKU</th>
            <th>Part</th>
            <th>Type</th>
            <th>Qty</th>
            <th>Detail</th>
            <th>User</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row: Movement) => (
            <tr key={`${row.id}-${row.dateKey}`}>
              <td>{row.date}</td>
              <td>{row.sku}</td>
              <td>{row.name}</td>
              <td>{row.type}</td>
              <td style={{ textAlign: "right" }}>{row.quantity}</td>
              <td>{row.detail}</td>
              <td>{row.userName}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {rows.length === 0 && (
        <div className="empty">No stock movements.</div>
      )}
    </div>
  );
}
