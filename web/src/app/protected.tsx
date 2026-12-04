import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../features/auth/auth-context";

/** Redirects unauthenticated users to sign-in (T018). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <p className="page-loading" role="status">
        <span className="spinner" aria-hidden /> یه لحظه…
      </p>
    );
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
