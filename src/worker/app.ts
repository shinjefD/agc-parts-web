import { Hono } from "hono";
import {
  checkWriteOrigin,
  registerAuthRoutes,
  type AppEnv,
} from "./auth.ts";

export const app = new Hono<AppEnv>();

app.use("/api/*", checkWriteOrigin);
app.use("/api/auth/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});

app.get("/api/health", (c) => c.json({ ok: true }));
registerAuthRoutes(app);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(
    "Unhandled API error:",
    error instanceof Error ? error.message : error,
  );
  return c.json({ error: "Something went wrong." }, 500);
});

export default app;
