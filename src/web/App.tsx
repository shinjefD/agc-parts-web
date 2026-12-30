import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";
import "./styles.css";
import { AuthProvider, useAuth, type Role } from "./auth";
import LoginPage from "./pages/Login";
import UnauthorizedPage from "./pages/Unauthorized";
import DashboardPage from "./pages/Dashboard";
import ProductsPage from "./pages/Products";
import StocksPage from "./pages/Stocks";
import CustomersPage from "./pages/Customers";
import ReceiptsPage from "./pages/Receipts";
import InvoicesPage from "./pages/Invoices";
import NewSalePage from "./pages/NewSale";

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
    <BrowserRouter>
      <AuthProvider>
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
          <Route
            path="/new-sale"
            element={
              <RequireRole requiredRole="admin">
                <NewSalePage />
              </RequireRole>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
