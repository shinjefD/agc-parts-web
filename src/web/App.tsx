import { useEffect, useState } from "react";
import "./styles.css";

type HealthState = "loading" | "ok" | "error";

function App() {
  const [health, setHealth] = useState<HealthState>("loading");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Health check failed: ${response.status}`);
        }
        return response.json() as Promise<{ ok?: boolean }>;
      })
      .then((data) => {
        if (!cancelled) {
          setHealth(data.ok === true ? "ok" : "error");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHealth("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="shell">
      <h1>AGC Parts</h1>
      <p>Scaffold ready.</p>
      <p className={`health health-${health}`}>
        API health: {health === "loading" ? "checking..." : health}
      </p>
    </main>
  );
}

export default App;
