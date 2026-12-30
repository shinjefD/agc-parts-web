import { useState } from "react";
import { useAuth } from "../auth";

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const USERNAME_PATTERN = /^[a-z][a-z0-9._-]{1,31}$/;
  const PIN_PATTERN = /^\d{4,8}$/;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    const cleanUsername = username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setError("Enter a valid username.");
      return;
    }
    if (!PIN_PATTERN.test(pin)) {
      setError("Enter a 4 to 8 digit PIN.");
      return;
    }

    setSubmitting(true);
    try {
      await login(cleanUsername, pin);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Username or PIN is incorrect.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="shell">
      <div className="card">
        <h1>Sign In</h1>
        <form onSubmit={handleSubmit} className="form">
          <label>
            Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
              autoComplete="username"
              required
            />
          </label>
          <label>
            PIN
            <input
              type="text"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              disabled={submitting}
              autoComplete="current-password"
              required
              maxLength={8}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="hint">
          Demo credentials are configured in the server environment. Contact
          your administrator for your username and PIN.
        </p>
      </div>
    </div>
  );
}
