import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Manga } from "@/lib/types";

export interface CartItem {
  id: string;
  title: string;
  coverUrl: string | null;
  priceInCents: number;
  quantity: number;
}

const key = "payflow.cart";
const CartContext = createContext<{
  items: CartItem[];
  add: (manga: Manga, quantity: number) => void;
  setQuantity: (id: string, quantity: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  consume: (purchased: CartItem[]) => void;
} | null>(null);

export function parseCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) throw new Error("Carrinho inválido");
    return data.filter(
      (item): item is CartItem =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        (typeof item.coverUrl === "string" || item.coverUrl === null) &&
        Number.isSafeInteger(item.priceInCents) &&
        item.priceInCents >= 0 &&
        Number.isSafeInteger(item.quantity) &&
        item.quantity >= 1 &&
        Number.isSafeInteger(item.priceInCents * item.quantity),
    );
  } catch {
    toast.error("Não foi possível recuperar o carrinho salvo.");
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => parseCart(localStorage.getItem(key)));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      toast.error("Não foi possível salvar o carrinho neste navegador.");
    }
  }, [items]);
  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === key) setItems(parseCart(event.newValue));
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  function add(manga: Manga, quantity: number) {
    setItems((current) => {
      const existing = current.find((item) => item.id === manga.id);
      const next = (existing?.quantity ?? 0) + quantity;
      if (!Number.isSafeInteger(next) || !Number.isSafeInteger(next * manga.priceInCents)) {
        toast.error("Quantidade excede o limite permitido.");
        return current;
      }
      if (existing)
        return current.map((item) =>
          item.id === manga.id
            ? { ...item, quantity: next, priceInCents: manga.priceInCents }
            : item,
        );
      return [
        ...current,
        {
          id: manga.id,
          title: manga.title,
          coverUrl: manga.coverUrl,
          priceInCents: manga.priceInCents,
          quantity,
        },
      ];
    });
  }
  return (
    <CartContext.Provider
      value={{
        items,
        add,
        setQuantity: (id, quantity) =>
          setItems((current) =>
            current.map((item) =>
              item.id === id &&
              Number.isSafeInteger(quantity) &&
              quantity >= 1 &&
              Number.isSafeInteger(quantity * item.priceInCents)
                ? { ...item, quantity }
                : item,
            ),
          ),
        remove: (id) => setItems((current) => current.filter((item) => item.id !== id)),
        clear: () => setItems([]),
        consume: (purchased) =>
          setItems((current) =>
            current.flatMap((item) => {
              const quantity =
                item.quantity - (purchased.find((entry) => entry.id === item.id)?.quantity ?? 0);
              return quantity > 0 ? [{ ...item, quantity }] : [];
            }),
          ),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("CartProvider ausente");
  return value;
}
