import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";
import "./styles.css";
import { AuthProvider, useAuth, type Role } from "./auth";

function RequireRole({ children, requiredRole }: { children: React.ReactNode; requiredRole: Role }) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (isLoading) return null;

  if (!isAuthenticated()) {
    navigate("/signin", { replace: true });
    return null;
  }

  if (requiredRole === "admin" && user?.role !== "admin") {
    navigate("/unauthorized", { replace: true });
    return null;
  }

  return <>{children}</>;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/signin" element={<LoginPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route
            path="/"
            element={
              <RequireRole requiredRole="admin">
                <DashboardPage />
              </RequireRole>
            }
          />
          <Route
            path="/pricelist"
            element={
              <RequireRole requiredRole="admin">
                <ProductsPage />
              </RequireRole>
            }
          />
          <Route
            path="/stocks"
            element={
              <RequireRole requiredRole="admin">
                <StocksPage />
              </RequireRole>
            }
          />
          <Route
            path="/customers"
            element={
              <RequireRole requiredRole="admin">
                <CustomersPage />
              </RequireRole>
            }
          />
          <Route
            path="/receipts"
            element={
              <RequireRole requiredRole="admin">
                <ReceiptsPage />
              </RequireRole>
            }
          />
          <Route
            path="/invoices"
            element={
              <RequireRole requiredRole="admin">
                <InvoicesPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

// Placeholder pages — will be replaced with real implementations.
function LoginPage() {
  return <div className="shell"><h2>Sign In</h2><p>Login form coming soon.</p></div>;
}
function UnauthorizedPage() {
  return <div className="shell"><h2>Unauthorized</h2><p>You do not have access to this page.</p></div>;
}
function DashboardPage() {
  return <div className="shell"><h2>Dashboard</h2><p>Dashboard coming soon.</p></div>;
}
function ProductsPage() {
  return <div className="shell"><h2>Pricelist</h2><p>Pricelist coming soon.</p></div>;
}
function StocksPage() {
  return <div className="shell"><h2>Stocks</h2><p>Stocks coming soon.</p></div>;
}
function CustomersPage() {
  return <div className="shell"><h2>Customers</h2><p>Customers coming soon.</p></div>;
}
function ReceiptsPage() {
  return <div className="shell"><h2>Receipts</h2><p>Receipts coming soon.</p></div>;
}
function InvoicesPage() {
  return <div className="shell"><h2>Invoices</h2><p>Invoices coming soon.</p></div>;
}

export default App;
