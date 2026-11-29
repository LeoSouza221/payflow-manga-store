// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { CheckoutPage } from "./checkout";
import { CartPage } from "@/features/cart/cart-page";
import { ApiError } from "@/lib/api";

const request = vi.fn();
vi.mock("@/features/auth/auth", () => ({
  useAuth: () => ({ user: { id: "user-1", name: "Leitor" } }),
}));
vi.mock("@/features/cart/cart", () => ({
  useCart: () => ({
    items: [
      {
        id: "manga-1",
        title: "História",
        quantity: 1,
        priceInCents: 2990,
        coverUrl: null,
      },
    ],
    consume: vi.fn(),
  }),
}));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    authenticatedRequest: (...args: unknown[]) => request(...args),
  };
});

function renderCheckout(initialPath = "/checkout") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function CurrentLocation() {
    const location = useLocation();
    return <span data-testid="location">{location.pathname + location.search}</span>;
  }
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <CurrentLocation />
        <Routes>
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("checkout", () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<unknown>) => callback(),
      },
    });
  });
  afterEach(cleanup);

  it("apresenta PIX simulado como método de pagamento selecionado", () => {
    renderCheckout();
    const pix = screen.getByRole("radio", {
      name: "PIX simulado",
    }) as HTMLInputElement;
    expect(pix.checked).toBe(true);
    expect(screen.getByText("Método de pagamento")).toBeTruthy();
    expect(screen.getByText(/não pode ser pago/)).toBeTruthy();
  });

  it("envia apenas identificadores e quantidades e bloqueia nova criação após perda de resposta", async () => {
    request.mockRejectedValue(new TypeError("network"));
    const view = renderCheckout();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    await screen.findByText("Resultado do pedido ainda não confirmado");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("/api/orders", {
      method: "POST",
      body: JSON.stringify({ items: [{ mangaId: "manga-1", quantity: 1 }] }),
    });
    view.unmount();
    renderCheckout();
    expect(screen.getByText("Resultado do pedido ainda não confirmado")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("apresenta o carrinho atual ao iniciar outro pedido e retoma o novo pedido depois", async () => {
    localStorage.setItem(
      "payflow.checkout.user-1",
      JSON.stringify({ state: "created", orderId: "order-old" }),
    );
    request.mockImplementation(async (path: string) => {
      if (path === "/api/orders" || path === "/api/orders/order-new")
        return {
          order: {
            id: "order-new",
            status: "pending_payment",
            totalAmount: 2990,
            items: [{ id: "item-new", title: "História", quantity: 1 }],
          },
        };
      throw new ApiError(404, "not found");
    });
    const view = renderCheckout("/cart");
    fireEvent.click(screen.getByRole("link", { name: "Seguir para checkout" }));
    expect(screen.getByRole("button", { name: "Confirmar pedido" })).toBeTruthy();
    expect(screen.getByText("1 × História")).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("payflow.checkout.user-1") ?? "{}").orderId).toBe(
      "order-old",
    );

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    await screen.findByText("Pedido criado");
    expect(screen.getByTestId("location").textContent).toBe("/checkout");
    expect(request).toHaveBeenCalledWith("/api/orders", {
      method: "POST",
      body: JSON.stringify({ items: [{ mangaId: "manga-1", quantity: 1 }] }),
    });
    expect(JSON.parse(localStorage.getItem("payflow.checkout.user-1") ?? "{}").orderId).toBe(
      "order-new",
    );
    view.unmount();
    renderCheckout();
    expect(await screen.findByText("Número: order-new")).toBeTruthy();
  });

  it("mantém o bloqueio de resultado incerto ao acessar pelo carrinho", () => {
    localStorage.setItem("payflow.checkout.user-1", JSON.stringify({ state: "submitting" }));
    renderCheckout("/cart");
    fireEvent.click(screen.getByRole("link", { name: "Seguir para checkout" }));
    expect(screen.getByText("Resultado do pedido ainda não confirmado")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("não substitui pedido alterado em outra aba ao confirmar o carrinho", async () => {
    localStorage.setItem(
      "payflow.checkout.user-1",
      JSON.stringify({ state: "created", orderId: "order-old" }),
    );
    request.mockRejectedValue(new Error("offline"));
    renderCheckout("/cart");
    fireEvent.click(screen.getByRole("link", { name: "Seguir para checkout" }));
    localStorage.setItem(
      "payflow.checkout.user-1",
      JSON.stringify({ state: "created", orderId: "order-other" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/orders/order-other"));
    expect(screen.getByText(/estado do checkout mudou/)).toBeTruthy();
    expect(request).not.toHaveBeenCalledWith("/api/orders", expect.anything());
    expect(JSON.parse(localStorage.getItem("payflow.checkout.user-1") ?? "{}").orderId).toBe(
      "order-other",
    );
  });

  it("não apaga pedido que outra aba concluiu antes da liberação", async () => {
    localStorage.setItem("payflow.checkout.user-1", JSON.stringify({ state: "submitting" }));
    renderCheckout();
    fireEvent.click(screen.getByRole("checkbox"));
    localStorage.setItem(
      "payflow.checkout.user-1",
      JSON.stringify({ state: "created", orderId: "order-1" }),
    );
    request.mockRejectedValue(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Liberar novo pedido" }));
    await waitFor(() => expect(screen.getByText(/estado do checkout mudou/)).toBeTruthy());
    expect(JSON.parse(localStorage.getItem("payflow.checkout.user-1") ?? "{}").orderId).toBe(
      "order-1",
    );
  });

  it("mostra o pedido validado e a resposta PIX simulada sem enviar valores", async () => {
    request.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/api/orders" || path === "/api/orders/order-1")
        return {
          order: {
            id: "order-1",
            status: "pending_payment",
            totalAmount: 2990,
            items: [{ id: "item-1", title: "História", quantity: 1 }],
          },
        };
      if (!options) throw new ApiError(404, "not found");
      return {
        payment: {
          state: "created",
          providerStatus: "pending",
          pixCode: "simulado",
        },
      };
    });
    renderCheckout();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    fireEvent.click(await screen.findByRole("button", { name: "Gerar PIX simulado" }));
    expect(await screen.findByText("Código PIX fictício (não pagável)")).toBeTruthy();
    expect(screen.getByText("Status do provedor: pendente")).toBeTruthy();
    expect(request).toHaveBeenCalledWith("/api/orders/order-1/payment", {
      method: "POST",
      body: "{}",
    });
  });

  it("exibe a aprovação local e atualiza o status do pedido", async () => {
    let paid = false;
    request.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/api/orders" || path === "/api/orders/order-1")
        return {
          order: {
            id: "order-1",
            status: paid ? "paid" : "pending_payment",
            totalAmount: 2990,
            items: [{ id: "item-1", title: "História", quantity: 1 }],
          },
        };
      if (!options) throw new ApiError(404, "not found");
      paid = true;
      return {
        payment: {
          state: "created",
          providerStatus: "approved",
          pixCode: null,
        },
      };
    });
    renderCheckout();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    fireEvent.click(await screen.findByRole("button", { name: "Gerar PIX simulado" }));
    expect(await screen.findByText(/Pagamento aprovado em modo de teste/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Status: Pago/)).toBeTruthy());
    expect(screen.queryByText("Status do provedor: pendente")).toBeNull();
    expect(screen.queryByText("Código PIX fictício (não pagável)")).toBeNull();
  });
});
