import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ErrorState } from "@/components/shared";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth/auth";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { Main } from "@/components/layout/main";

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <Main />
      <Footer />
    </div>
  );
}

export function ProtectedRoute() {
  const { user, loading, error, retry } = useAuth();
  const location = useLocation();
  if (loading) return <p role="status">Validando sessão...</p>;
  if (error && (!(error instanceof ApiError) || error.status !== 401))
    return <ErrorState error={error} retry={retry} />;
  if (!user)
    return (
      <Navigate
        to={`/auth?tab=login&returnTo=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  return <Outlet />;
}
