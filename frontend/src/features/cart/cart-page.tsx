import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Cover, EmptyState, HomeLink, Price, Quantity } from "@/components/shared";
import { useCart } from "./cart";
import { money } from "@/lib/utils";

export function CartPage() {
  const { items, setQuantity, remove } = useCart();
  const total = items.reduce((sum, item) => sum + item.priceInCents * item.quantity, 0);
  return (
    <div className="space-y-6">
      <HomeLink />
      <h1 className="text-3xl font-bold">Seu carrinho</h1>
      {items.length === 0 ? (
        <EmptyState title="Seu carrinho está vazio">
          <Link className="text-primary hover:underline" to="/">
            Explorar o catálogo
          </Link>
        </EmptyState>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            {items.map((item) => (
              <article
                key={item.id}
                className="flex gap-4 rounded-xl border border-border bg-card p-4"
              >
                <Link to={`/manga/${item.id}`}>
                  <Cover path={item.coverUrl} title={item.title} className="h-28 w-20 rounded-md" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                  <Link className="font-semibold hover:text-primary" to={`/manga/${item.id}`}>
                    {item.title}
                  </Link>
                  <span className="text-sm text-muted">
                    Unitário: <Price cents={item.priceInCents} />
                  </span>
                  <Quantity
                    value={item.quantity}
                    onChange={(value) => setQuantity(item.id, value)}
                    label={`Quantidade de ${item.title}`}
                  />
                </div>
                <div className="flex flex-col items-end justify-between gap-2">
                  <strong>{money(item.priceInCents * item.quantity)}</strong>
                  <button
                    aria-label={`Remover ${item.title}`}
                    onClick={() => remove(item.id)}
                    className="p-2 text-muted hover:text-primary"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </article>
            ))}
          </div>
          <aside className="h-fit space-y-4 rounded-xl border border-border bg-card p-6">
            <h2 className="text-xl font-semibold">Resumo</h2>
            <div className="flex justify-between gap-3">
              <span>Total estimado</span>
              <strong>{money(total)}</strong>
            </div>
            <p className="text-sm text-muted">
              O backend valida disponibilidade e preços ao criar o pedido.
            </p>
            <Button asChild className="w-full">
              <Link to="/checkout?new=1">Seguir para checkout</Link>
            </Button>
          </aside>
        </div>
      )}
    </div>
  );
}
