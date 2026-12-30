import { Hono } from "hono";
import {
  checkWriteOrigin,
  registerAuthRoutes,
  type AppEnv,
} from "./auth.ts";
import { registerCustomerRoutes } from "./customers.ts";
import { registerDashboardRoutes } from "./dashboard.ts";
import { registerProductRoutes } from "./products.ts";
import { registerSalesReadRoutes } from "./sales.ts";
import { registerSalesWriteRoutes } from "./sales-write.ts";
import { registerStockReadRoutes } from "./stock.ts";
import { registerStockWriteRoutes } from "./stock-write.ts";

export const app = new Hono<AppEnv>();

app.use("/api/*", checkWriteOrigin);
app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});

app.get("/api/health", (c) => c.json({ ok: true }));
registerAuthRoutes(app);
registerProductRoutes(app);
registerCustomerRoutes(app);
registerSalesReadRoutes(app);
registerSalesWriteRoutes(app);
registerStockReadRoutes(app);
registerStockWriteRoutes(app);
registerDashboardRoutes(app);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(
    "Unhandled API error:",
    error instanceof Error ? error.message : error,
  );
  return c.json({ error: "Something went wrong." }, 500);
});

export default app;
