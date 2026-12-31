import { useState } from "react";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassButton } from "../components/GlassButton";
import { ThemeSwitch } from "../components/ThemeSwitch";
import { Icon } from "../components/Icon";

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
    <Shell maxWidth="sm" padding="lg" showNav={false} className="login-shell">
      <div className="login-theme">
        <ThemeSwitch />
      </div>
      <div className="login-brand">
        <span className="brand-mark">
          <Icon name="logo" size={24} />
        </span>
        <div>
          <div className="brand-name">AGC Parts</div>
          <div className="brand-sub">Auto supply · Sales &amp; Inventory</div>
        </div>
      </div>

      <GlassCard padding="lg" className="login-card">
        <h1 className="login-title">Sign In</h1>
        <p className="login-sub">
          Enter your username and PIN to access AGC Parts.
        </p>
        <form onSubmit={handleSubmit} className="login-form">
          <GlassInput
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={submitting}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            startIcon="user"
            placeholder="e.g. owner"
            helper="Configured by your administrator."
          />
          <GlassInput
            label="PIN"
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            disabled={submitting}
            autoComplete="current-password"
            maxLength={8}
            startIcon="lock"
            placeholder="4 to 8 digits"
            helper="4 to 8 digits."
          />
          {error && (
            <div className="dialog-callout login-error" role="alert">
              <span className="dialog-callout__icon" aria-hidden="true">
                <Icon name="alert" size={16} />
              </span>
              <span>{error}</span>
            </div>
          )}
          <GlassButton
            type="submit"
            variant="primary"
            size="lg"
            block
            isLoading={submitting}
            disabled={submitting}
          >
            {submitting ? "Signing in…" : "Sign in"}
          </GlassButton>
        </form>
      </GlassCard>
      <p className="hint login-hint">
        Demo credentials are configured in the server environment. Contact your
        administrator for your username and PIN.
      </p>
    </Shell>
  );
}
