import { pool } from '../database/pool.js';
import { InvalidCredentialsError } from '../errors/auth.errors.js';
import type { Order, OrderItemRow, OrderItemSnapshot, OrderRow } from '../types/order.js';

function mapOrder(row: OrderRow, items: OrderItemRow[]): Order {
  return {
    id: row.id,
    status: row.status,
    subtotalAmount: Number(row.subtotal_amount),
    totalAmount: Number(row.total_amount),
    currency: row.currency,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.map((item) => ({
      id: item.id,
      mangaId: item.mangadex_id,
      title: item.title_snapshot,
      coverUrl: item.cover_url_snapshot,
      unitPrice: Number(item.unit_price),
      quantity: Number(item.quantity),
      subtotalAmount: Number(item.subtotal_amount),
    })),
  };
}

export async function saveOrder(
  userId: string,
  items: OrderItemSnapshot[],
  total: number,
): Promise<Order> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<OrderRow>(
      `INSERT INTO orders (user_id, subtotal_amount, total_amount)
       VALUES ($1, $2, $2) RETURNING *`,
      [userId, total],
    );
    const order = result.rows[0];
    if (!order) throw new Error('Failed to create order');
    const savedItems: OrderItemRow[] = [];
    for (const item of items) {
      const saved = await client.query<OrderItemRow>(
        `INSERT INTO order_items
         (order_id, mangadex_id, title_snapshot, cover_url_snapshot, unit_price, quantity, subtotal_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          order.id,
          item.mangaId,
          item.title,
          item.coverUrl,
          item.unitPrice,
          item.quantity,
          item.subtotalAmount,
        ],
      );
      if (!saved.rows[0]) throw new Error('Failed to create order item');
      savedItems.push(saved.rows[0]);
    }
    await client.query('COMMIT');
    return mapOrder(order, savedItems);
  } catch (error) {
    await client.query('ROLLBACK');
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23503' &&
      'constraint' in error &&
      error.constraint === 'orders_user_id_fkey'
    ) {
      throw new InvalidCredentialsError('User no longer exists', { cause: error });
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function findOrders(userId: string, orderId?: string): Promise<Order[]> {
  const orders = await pool.query<OrderRow>(
    `SELECT * FROM orders WHERE user_id = $1 AND ($2::uuid IS NULL OR id = $2)
     ORDER BY created_at DESC, id`,
    [userId, orderId ?? null],
  );
  if (!orders.rows.length) return [];
  const items = await pool.query<OrderItemRow>(
    `SELECT order_items.* FROM order_items
     JOIN orders ON orders.id = order_items.order_id
     WHERE orders.user_id = $1 AND orders.id = ANY($2::uuid[])
     ORDER BY order_items.id`,
    [userId, orders.rows.map((order) => order.id)],
  );
  return orders.rows.map((order) =>
    mapOrder(
      order,
      items.rows.filter((item) => item.order_id === order.id),
    ),
  );
}

export async function hasCoverSnapshot(mangaId: string, coverUrl: string): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM order_items WHERE mangadex_id = $1 AND cover_url_snapshot = $2 LIMIT 1`,
    [mangaId, coverUrl],
  );
  return rows.length > 0;
}
