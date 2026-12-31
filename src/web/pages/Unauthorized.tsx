import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassButton } from "../components/GlassButton";

export default function UnauthorizedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <Shell maxWidth="sm" padding="lg" showNav={false} className="login-shell">
      <GlassCard padding="lg" className="login-card unauthorized-card">
        <span className="dialog-icon dialog-icon--danger" aria-hidden="true">
          !
        </span>
        <h1 className="login-title">Unauthorized</h1>
        <p className="login-sub">
          You do not have access to this page.{" "}
          {user
            ? `Signed in as ${user.displayName} (${user.role}).`
            : "Please sign in with an account that has access."}
        </p>
        <GlassButton block onClick={() => navigate("/signin")}>
          Go to Sign In
        </GlassButton>
      </GlassCard>
    </Shell>
  );
}
