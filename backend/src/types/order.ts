export interface OrderItemInput {
  mangaId: string;
  quantity: number;
}

export interface OrderItemSnapshot extends OrderItemInput {
  title: string;
  coverUrl: string | null;
  unitPrice: number;
  subtotalAmount: number;
}

export interface OrderItem extends OrderItemSnapshot {
  id: string;
}

export interface Order {
  id: string;
  status: 'pending_payment' | 'paid' | 'payment_failed' | 'cancelled';
  subtotalAmount: number;
  totalAmount: number;
  currency: 'BRL';
  createdAt: Date;
  updatedAt: Date;
  items: OrderItem[];
}

export interface OrderRow {
  id: string;
  status: Order['status'];
  subtotal_amount: string;
  total_amount: string;
  currency: 'BRL';
  created_at: Date;
  updated_at: Date;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  mangadex_id: string;
  title_snapshot: string;
  cover_url_snapshot: string | null;
  unit_price: string;
  quantity: string;
  subtotal_amount: string;
}
