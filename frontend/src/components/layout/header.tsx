import { ShoppingBag, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth";
import { useCart } from "@/features/cart/cart";

export function Header() {
  const { user, loading } = useAuth();
  const { items } = useCart();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link to="/" className="text-lg font-black tracking-tight sm:text-xl">
          <span className="text-primary">PAYFLOW</span> MANGA
        </Link>
        <nav
          className="flex items-center gap-2 sm:gap-4"
          aria-label="Navegação principal"
        >
          {!loading &&
            (user ? (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/profile">
                  <UserRound /> <span className="hidden sm:inline">Perfil</span>
                  <span className="sr-only sm:not-sr-only sm:hidden">
                    Perfil
                  </span>
                </Link>
              </Button>
            ) : (
              <>
                <Link
                  className="text-sm hover:text-primary"
                  to="/auth?tab=login"
                >
                  Entrar
                </Link>
                <Button size="sm" asChild>
                  <Link to="/auth?tab=register">Cadastro</Link>
                </Button>
              </>
            ))}
          <Link
            to="/cart"
            className="relative rounded-md p-2"
            aria-label={`Carrinho, ${count} unidades`}
          >
            <ShoppingBag size={21} />
            {count > 0 && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 rounded-full bg-primary px-1.5 text-xs font-bold text-background"
              >
                {count}
              </span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
