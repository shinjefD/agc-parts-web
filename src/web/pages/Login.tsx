import { useState } from "react";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassButton } from "../components/GlassButton";
import { PageHeader } from "../components/Shell";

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
    <Shell maxWidth="sm" padding="lg" showNav={false}>
      <PageHeader
        title="Sign In"
        subtitle="Enter your username and PIN to access AGC Parts."
      />
      <GlassCard padding="lg">
        <form onSubmit={handleSubmit}>
          <GlassInput
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={submitting}
            autoComplete="username"
            helper="Configured by your administrator."
          />
          <GlassInput
            label="PIN"
            type="text"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            disabled={submitting}
            autoComplete="current-password"
            maxLength={8}
            helper="4 to 8 digits."
          />
          {error && <p className="error">{error}</p>}
          <div style={{ marginTop: "1rem" }}>
            <GlassButton
              type="submit"
              variant="primary"
              isLoading={submitting}
              disabled={submitting}
            >
              {submitting ? "Signing in…" : "Sign in"}
            </GlassButton>
          </div>
        </form>
        <p className="hint">
          Demo credentials are configured in the server environment. Contact
          your administrator for your username and PIN.
        </p>
      </GlassCard>
    </Shell>
  );
}
