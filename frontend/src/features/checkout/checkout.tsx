import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, HomeLink } from "@/components/shared";
import { ApiError, authenticatedRequest, errorMessage } from "@/lib/api";
import type { Order, Payment } from "@/lib/types";
import { money } from "@/lib/utils";
import { useAuth } from "@/features/auth/auth";
import { useCart } from "@/features/cart/cart";

type CheckoutRecord = { state: "submitting" } | { state: "created"; orderId: string };
const recordKey = (userId: string) => `payflow.checkout.${userId}`;

function readRecord(userId: string): CheckoutRecord | null {
  const raw = localStorage.getItem(recordKey(userId));
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data === "object" && data !== null && "state" in data) {
      if (data.state === "submitting") return { state: "submitting" };
      if (data.state === "created" && "orderId" in data && typeof data.orderId === "string") {
        return { state: "created", orderId: data.orderId };
      }
    }
  } catch {
    // An unreadable record is treated as an uncertain submission.
  }
  return { state: "submitting" };
}

function saveRecord(userId: string, record: CheckoutRecord | null) {
  if (record) localStorage.setItem(recordKey(userId), JSON.stringify(record));
  else localStorage.removeItem(recordKey(userId));
}

export function CheckoutPage() {
  const { user } = useAuth();
  const { items, consume } = useCart();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const userId = user?.id ?? "";
  const [startNew] = useState(() => new URLSearchParams(location.search).get("new") === "1");
  const [previousRecord] = useState(() => readRecord(userId));
  const [record, setRecord] = useState<CheckoutRecord | null>(() =>
    startNew && previousRecord?.state === "created" ? null : previousRecord,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const orderId = record?.state === "created" ? record.orderId : null;
  const order = useQuery({
    queryKey: ["order", userId, orderId],
    queryFn: () => authenticatedRequest<{ order: Order }>(`/api/orders/${orderId}`),
    enabled: Boolean(orderId),
  });
  const payment = useQuery({
    queryKey: ["payment", userId, orderId],
    queryFn: () => authenticatedRequest<{ payment: Payment }>(`/api/orders/${orderId}/payment`),
    enabled: Boolean(orderId),
    retry: false,
  });
  const noPayment = payment.error instanceof ApiError && payment.error.status === 404;
  const total = items.reduce((sum, item) => sum + item.priceInCents * item.quantity, 0);

  async function createOrder() {
    if (busy || !items.length || !navigator.locks) {
      if (!navigator.locks)
        setError("Este navegador não suporta a sincronização segura do checkout.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await navigator.locks.request(`payflow-checkout-${userId}`, async () => {
        const existing = readRecord(userId);
        const isPreviousOrder =
          startNew &&
          previousRecord?.state === "created" &&
          existing?.state === "created" &&
          previousRecord.orderId === existing.orderId;
        if (existing && !isPreviousOrder) {
          setRecord(existing);
          setError("O estado do checkout mudou em outra aba. Revise-o antes de continuar.");
          if (startNew) navigate("/checkout", { replace: true });
          return;
        }
        saveRecord(userId, { state: "submitting" });
        setRecord({ state: "submitting" });
        const snapshot = items.map((item) => ({ ...item }));
        let response: { order: Order };
        try {
          response = await authenticatedRequest<{ order: Order }>("/api/orders", {
            method: "POST",
            body: JSON.stringify({
              items: snapshot.map(({ id, quantity }) => ({
                mangaId: id,
                quantity,
              })),
            }),
          });
        } catch (caught) {
          if (caught instanceof ApiError && [400, 401, 404, 413, 415].includes(caught.status)) {
            saveRecord(userId, null);
            setRecord(null);
          }
          throw caught;
        }
        const created = {
          state: "created" as const,
          orderId: response.order.id,
        };
        saveRecord(userId, created);
        setRecord(created);
        if (startNew) navigate("/checkout", { replace: true });
        consume(snapshot);
        queryClient.setQueryData(["order", userId, response.order.id], response);
        await queryClient.invalidateQueries({ queryKey: ["orders"] });
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function createPayment() {
    if (busy || !orderId || !navigator.locks) return;
    setBusy(true);
    setError("");
    try {
      await navigator.locks.request(`payflow-checkout-${userId}`, async () => {
        const result = await authenticatedRequest<{ payment: Payment }>(
          `/api/orders/${orderId}/payment`,
          {
            method: "POST",
            body: JSON.stringify({}),
          },
        );
        queryClient.setQueryData(["payment", userId, orderId], result);
        if (result.payment.providerStatus === "approved") {
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["order", userId, orderId],
            }),
            queryClient.invalidateQueries({ queryKey: ["orders", userId] }),
          ]);
        }
      });
    } catch (caught) {
      setError(`${errorMessage(caught)} Consulte o estado da tentativa antes de prosseguir.`);
      await payment.refetch();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["order", userId, orderId] }),
        queryClient.invalidateQueries({ queryKey: ["orders", userId] }),
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!navigator.locks) {
      setError("Este navegador não suporta a sincronização segura do checkout.");
      return;
    }
    setBusy(true);
    try {
      await navigator.locks.request(`payflow-checkout-${userId}`, async () => {
        const current = readRecord(userId);
        if (JSON.stringify(current) !== JSON.stringify(record)) {
          setRecord(current);
          setError("O estado do checkout mudou em outra aba. Revise-o antes de continuar.");
          return;
        }
        saveRecord(userId, null);
        setRecord(null);
        setError("");
        setAcknowledged(false);
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <HomeLink />
      <h1 className="text-3xl font-bold">Checkout</h1>
      {error && (
        <p role="alert" className="rounded-lg border border-red-800 p-4 text-red-200">
          {error}
        </p>
      )}
      {record?.state === "submitting" ? (
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <h2 className="text-xl font-semibold">Resultado do pedido ainda não confirmado</h2>
          <p className="text-zinc-300">
            A resposta pode ter sido interrompida. Para evitar duplicação, verifique seu histórico
            antes de iniciar outro pedido.
          </p>
          <Button asChild variant="outline">
            <Link to="/profile?tab=orders">Consultar meus pedidos</Link>
          </Button>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />{" "}
            Já consultei meus pedidos e entendo o risco de criar outro.
          </label>
          <Button
            disabled={!acknowledged || busy}
            onClick={() => {
              void reset();
            }}
          >
            Liberar novo pedido
          </Button>
        </div>
      ) : orderId ? (
        <div className="space-y-5">
          {order.isPending ? (
            <p role="status">Carregando pedido...</p>
          ) : order.isError ? (
            <ErrorState
              error={order.error}
              retry={() => {
                void order.refetch();
              }}
            />
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-card p-6">
              <h2 className="text-xl font-semibold">Pedido criado</h2>
              <p className="break-all text-sm">Número: {order.data.order.id}</p>
              <p>
                Status:{" "}
                {order.data.order.status === "pending_payment"
                  ? "Aguardando pagamento"
                  : order.data.order.status === "paid"
                    ? "Pago"
                    : order.data.order.status}
              </p>
              <p>
                Total validado: <strong>{money(order.data.order.totalAmount)}</strong>
              </p>
              <ul className="text-sm text-muted">
                {order.data.order.items.map((item) => (
                  <li key={item.id}>
                    {item.quantity} × {item.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {payment.isPending ? (
            <p role="status">Consultando tentativa PIX...</p>
          ) : payment.isError && !noPayment ? (
            <ErrorState
              error={payment.error}
              retry={() => {
                void payment.refetch();
              }}
            />
          ) : noPayment ? (
            <div className="space-y-3 rounded-xl border border-border bg-card p-6">
              <h2 className="font-semibold">PIX demonstrativo</h2>
              <p className="text-sm text-muted">
                A criação do pedido não inicia o pagamento. Configure o gateway ou o modo de teste
                no backend.
              </p>
              <Button
                disabled={busy || order.isError}
                onClick={() => {
                  void createPayment();
                }}
              >
                {busy ? "Processando..." : "Gerar PIX simulado"}
              </Button>
            </div>
          ) : (
            payment.data && (
              <div className="space-y-3 rounded-xl border border-border bg-card p-6">
                <h2 className="text-xl font-semibold">Tentativa de pagamento simulada</h2>
                <p>
                  Status local:{" "}
                  {payment.data.payment.state === "created"
                    ? "Criada"
                    : payment.data.payment.state === "creating"
                      ? "Em processamento"
                      : "Resultado desconhecido — necessita análise"}
                </p>
                {payment.data.payment.providerStatus === "pending" && (
                  <p>Status do provedor: pendente</p>
                )}
                {payment.data.payment.providerStatus === "approved" && (
                  <p>Pagamento aprovado em modo de teste — nenhuma cobrança real foi feita.</p>
                )}
                {payment.data.payment.pixCode && (
                  <div>
                    <p className="mb-2 text-sm text-muted">Código PIX fictício (não pagável)</p>
                    <code className="block break-all rounded bg-background p-3">
                      {payment.data.payment.pixCode}
                    </code>
                  </div>
                )}
                {payment.data.payment.providerStatus !== "approved" && (
                  <p className="text-sm text-muted">
                    A consulta retorna apenas o registro local; não há confirmação automática do
                    provedor.
                  </p>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    void payment.refetch();
                  }}
                >
                  Atualizar estado
                </Button>
              </div>
            )
          )}
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/profile?tab=orders">Meus pedidos</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Voltar à loja</Link>
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                void reset();
              }}
            >
              Iniciar novo pedido
            </Button>
          </div>
        </div>
      ) : !items.length ? (
        <EmptyState title="Seu carrinho está vazio">
          <Link className="text-primary" to="/">
            Explorar o catálogo
          </Link>
        </EmptyState>
      ) : (
        <div className="space-y-5 rounded-xl border border-border bg-card p-6">
          <p>Cliente: {user?.name}</p>
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4">
                <span>
                  {item.quantity} × {item.title}
                </span>
                <span>{money(item.quantity * item.priceInCents)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-border pt-4">
            <span>Total estimado</span>
            <strong>{money(total)}</strong>
          </p>
          <p className="text-sm text-muted">Os preços serão validados pelo servidor.</p>
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="font-semibold">Método de pagamento</legend>
            <label className="flex items-center gap-3">
              <input type="radio" name="paymentMethod" value="pix" defaultChecked />
              PIX simulado
            </label>
            <p className="text-sm text-muted">
              O código é fictício, não pode ser pago e não confirma uma compra real.
            </p>
          </fieldset>
          <Button
            disabled={busy}
            onClick={() => {
              void createOrder();
            }}
          >
            {busy ? "Criando pedido..." : "Confirmar pedido"}
          </Button>
        </div>
      )}
    </div>
  );
}
