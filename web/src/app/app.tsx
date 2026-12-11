import { lazy, Suspense } from "react";
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "../features/auth/auth-context";
import { RequireAuth } from "./protected";
import { ErrorBoundary } from "./error-boundary";
import { Owl } from "../design/owl";
import { Icon } from "../design/icons";
import { fa } from "../design/persian";
import "./app.css";

const LandingPage = lazy(() => import("../features/landing/landing"));
const AuthPage = lazy(() => import("../features/auth/auth-page"));
const ExpoPage = lazy(() => import("../features/expo/expo"));
const MonitorPage = lazy(() => import("../features/monitor/monitor"));
const DashboardPage = lazy(() => import("../features/dashboard/dashboard"));
const AdminPage = lazy(() => import("../features/admin/admin"));

function Header() {
  const { user, logout, quota } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // the auth sheet and the expo welcome are their own scenes with their own way home
  if (pathname === "/login" || pathname === "/register" || pathname === "/expo") return null;
  const usedPct = quota ? Math.min(100, (100 * quota.usedSeconds) / Math.max(1, quota.limitSeconds)) : 0;
  return (
    <header className="app-header">
      <div className="page app-header-inner">
        <Link to="/" className="brand">
          <Owl size={34} />
          <span>جغد</span>
        </Link>
        {user ? (
          <>
            <nav className="app-nav" aria-label="بخش‌ها">
              <NavLink to="/monitor">
                <Icon name="watch" size={20} live />
                پایش
              </NavLink>
              <NavLink to="/dashboard">
                <Icon name="dashboard" size={20} />
                داشبورد
              </NavLink>
              {user.admin && <NavLink to="/admin">آمار</NavLink>}
            </nav>
            <div className="app-header-end">
              {quota && (
                <span className="quota-mini" title="سهمیه‌ی این ماه">
                  <span className="quota-mini-bar" aria-hidden>
                    <i style={{ inlineSize: `${usedPct}%` }} />
                  </span>
                  <span className="xs muted num">
                    {fa(Math.floor(quota.usedSeconds / 3600))} از {fa(Math.floor(quota.limitSeconds / 3600))} ساعت
                  </span>
                </span>
              )}
              {/* a guest has no password: signing out would lose the account for good */}
              {!user.guest && (
                <button
                  className="btn btn-ghost"
                  onClick={async () => {
                    await logout();
                    navigate("/", { replace: true });
                  }}
                >
                  <Icon name="logout" size={18} />
                  خروج
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="app-header-end">
            <Link to="/login" className="btn btn-ghost">
              ورود
            </Link>
            <Link to="/register" className="btn btn-primary">
              ساخت حساب
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Header />
          <Suspense
            fallback={
              <p className="page-loading" role="status">
                <span className="spinner" aria-hidden /> یه لحظه…
              </p>
            }
          >
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="/expo" element={<ExpoPage />} />
              <Route
                path="/monitor"
                element={
                  <RequireAuth>
                    <MonitorPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <RequireAuth>
                    <DashboardPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireAuth>
                    <AdminPage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
