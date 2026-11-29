import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState } from "@/components/shared";
import { authenticatedRequest, errorMessage } from "@/lib/api";
import type { Order } from "@/lib/types";
import { money } from "@/lib/utils";
import { useAuth } from "@/features/auth/auth";

const labels: Record<Order["status"], string> = {
  pending_payment: "Aguardando pagamento",
  paid: "Pago",
  payment_failed: "Pagamento falhou",
  cancelled: "Cancelado",
};

function Orders() {
  const { user } = useAuth();
  const orders = useQuery({
    queryKey: ["orders", user?.id],
    queryFn: () => authenticatedRequest<{ orders: Order[] }>("/api/orders"),
  });
  if (orders.isPending) return <p role="status">Carregando pedidos...</p>;
  if (orders.isError)
    return (
      <ErrorState
        error={orders.error}
        retry={() => {
          void orders.refetch();
        }}
      />
    );
  if (!orders.data.orders.length)
    return (
      <EmptyState title="Nenhum pedido ainda">
        <Link to="/" className="text-primary">
          Explorar o catálogo
        </Link>
      </EmptyState>
    );
  return (
    <div className="space-y-4">
      {orders.data.orders.map((order) => (
        <article key={order.id} className="space-y-3 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <p className="break-all font-semibold">Pedido {order.id}</p>
              <p className="text-sm text-muted">
                {new Date(order.createdAt).toLocaleString("pt-BR")}
              </p>
            </div>
            <Badge variant="outline" className="h-fit">
              {labels[order.status]}
            </Badge>
          </div>
          <ul className="space-y-1 text-sm text-zinc-300">
            {order.items.map((item) => (
              <li key={item.id}>
                {item.quantity} × {item.title} — {money(item.subtotalAmount)}
              </li>
            ))}
          </ul>
          <p className="font-semibold">Total: {money(order.totalAmount)}</p>
        </article>
      ))}
    </div>
  );
}

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const [params, setParams] = useSearchParams();
  const [pending, setPending] = useState(false);
  const tab = params.get("tab") === "orders" ? "orders" : "profile";
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold">Minha conta</h1>
      <div className="flex gap-6 border-b border-border" role="tablist" aria-label="Minha conta">
        {(
          [
            ["profile", "Perfil"],
            ["orders", "Pedidos"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={`px-2 py-3 ${tab === key ? "border-b-2 border-primary text-primary" : "text-muted"}`}
            onClick={() => setParams({ tab: key })}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "profile" ? (
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <div>
            <p className="text-sm text-muted">Nome</p>
            <p>{user?.name}</p>
          </div>
          <div>
            <p className="text-sm text-muted">E-mail</p>
            <p className="break-all">{user?.email}</p>
          </div>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              setPending(true);
              void signOut()
                .catch((error: unknown) => toast.error(errorMessage(error)))
                .finally(() => setPending(false));
            }}
          >
            {pending ? "Saindo..." : "Sair da conta"}
          </Button>
        </div>
      ) : (
        <Orders />
      )}
    </div>
  );
}
