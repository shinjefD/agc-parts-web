import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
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

export default function StocksPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const { data, isLoading, error, refetch } = useQuery<MovementsResponse>({
    queryKey: ["stock-movements"],
    queryFn: () => apiGet<MovementsResponse>("/api/stock/movements"),
  });

  if (isLoading) {
    return (
      <Shell maxWidth="md" padding="md">
        <div className="loading">Loading stock movements…</div>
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

  const rows = data?.movements ?? [];

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Stock Movements"
        actions={
          <GlassButton variant="secondary" onClick={() => refetch()}>
            Refresh
          </GlassButton>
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
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>

        {rows.length === 0 && (
          <div className="empty">No stock movements.</div>
        )}
      </GlassCard>
    </Shell>
  );
}
