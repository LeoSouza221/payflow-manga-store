export interface Manga {
  id: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  authors: string[];
  artists: string[];
  tags: string[];
  status: string;
  priceInCents: number;
}

export interface MangaPage {
  data: Manga[];
  limit: number;
  offset: number;
  total: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface Order {
  id: string;
  status: "pending_payment" | "paid" | "payment_failed" | "cancelled";
  subtotalAmount: number;
  totalAmount: number;
  currency: "BRL";
  createdAt: string;
  updatedAt: string;
  items: {
    id: string;
    mangaId: string;
    title: string;
    coverUrl: string | null;
    unitPrice: number;
    quantity: number;
    subtotalAmount: number;
  }[];
}

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  state: "creating" | "created" | "unknown";
  providerStatus: "pending" | "approved" | null;
  simulated: true;
  pixCode: string | null;
}
