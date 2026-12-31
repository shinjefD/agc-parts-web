import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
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
import { IconSprite } from "./components/Icon";

function RequireRole({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles: Role[];
}) {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) return null;

  if (!isAuthenticated()) {
    return <Navigate to="/signin" replace />;
  }

  const role = user?.role;
  if (!role) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}

function App() {
  return (
    <BrowserRouter>
      <IconSprite />
      <AuthProvider>
        <Routes>
          <Route path="/signin" element={<LoginPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route
            path="/"
            element={
              <RequireRole allowedRoles={["admin"]}>
                <DashboardPage />
              </RequireRole>
            }
          />
          <Route
            path="/pricelist"
            element={
              <RequireRole allowedRoles={["admin", "encoder"]}>
                <ProductsPage />
              </RequireRole>
            }
          />
          <Route
            path="/stocks"
            element={
              <RequireRole allowedRoles={["admin", "encoder"]}>
                <StocksPage />
              </RequireRole>
            }
          />
          <Route
            path="/customers"
            element={
              <RequireRole allowedRoles={["admin", "encoder"]}>
                <CustomersPage />
              </RequireRole>
            }
          />
          <Route
            path="/receipts"
            element={
              <RequireRole allowedRoles={["admin"]}>
                <ReceiptsPage />
              </RequireRole>
            }
          />
          <Route
            path="/invoices"
            element={
              <RequireRole allowedRoles={["admin"]}>
                <InvoicesPage />
              </RequireRole>
            }
          />
          <Route
            path="/new-sale"
            element={
              <RequireRole allowedRoles={["admin", "encoder"]}>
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
