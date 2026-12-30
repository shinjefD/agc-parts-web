import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function UnauthorizedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="shell">
      <h1>Unauthorized</h1>
      <p>
        You do not have access to this page.{" "}
        {user ? `Signed in as ${user.displayName} (${user.role}).` : ""}
      </p>
      <button onClick={() => navigate("/signin")}>Go to Sign In</button>
    </div>
  );
}
