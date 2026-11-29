import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, Link } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { Layout, ProtectedRoute } from "@/components/layout";
import { EmptyState } from "@/components/shared";
import { AuthProvider } from "@/features/auth/auth";
import { AuthPage } from "@/features/auth/auth-page";
import { CartProvider } from "@/features/cart/cart";
import { CartPage } from "@/features/cart/cart-page";
import { CatalogPage } from "@/features/catalog/catalog";
import { MangaPageView } from "@/features/catalog/manga-page";
import { CheckoutPage } from "@/features/checkout/checkout";
import { ProfilePage } from "@/features/profile/profile";
import { ApiError } from "@/lib/api";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        !(error instanceof ApiError && error.status < 500) && count < 1,
    },
    mutations: { retry: false },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<CatalogPage />} />
                <Route path="manga/:id" element={<MangaPageView />} />
                <Route path="cart" element={<CartPage />} />
                <Route path="auth" element={<AuthPage />} />
                <Route element={<ProtectedRoute />}>
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="checkout" element={<CheckoutPage />} />
                </Route>
                <Route
                  path="*"
                  element={
                    <EmptyState title="Página não encontrada">
                      <Link className="text-primary" to="/">
                        Voltar ao catálogo
                      </Link>
                    </EmptyState>
                  }
                />
              </Route>
            </Routes>
            <Toaster theme="dark" richColors />
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
