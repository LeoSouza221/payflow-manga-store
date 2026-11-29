// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { MangaPageView } from "./manga-page";

const add = vi.fn();
const manga = {
  id: "manga-1",
  title: "História",
  description: "Uma sinopse longa.",
  coverUrl: null,
  authors: [],
  artists: [],
  tags: [],
  status: "ongoing",
  priceInCents: 2990,
};
vi.mock("@/features/cart/cart", () => ({ useCart: () => ({ add }) }));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, publicRequest: async () => ({ manga }) };
});

afterEach(() => {
  cleanup();
  add.mockClear();
});

describe("detalhes do mangá", () => {
  it("apresenta a compra antes da sinopse e adiciona a quantidade escolhida", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/manga/manga-1"]}>
          <Routes>
            <Route path="/manga/:id" element={<MangaPageView />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const button = await screen.findByRole("button", {
      name: "Adicionar ao carrinho",
    });
    const description = screen.getByText("Uma sinopse longa.");
    expect(
      button.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aumentar quantidade" }));
    fireEvent.click(button);
    expect(add).toHaveBeenCalledWith(manga, 2);
  });
});
