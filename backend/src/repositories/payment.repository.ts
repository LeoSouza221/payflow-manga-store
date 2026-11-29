import { randomUUID } from 'node:crypto';
import { pool } from '../database/pool.js';
import type { GatewayPayment, Payment, PaymentRow } from '../types/payment.js';

function mapPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    orderId: row.order_id,
    amount: Number(row.amount),
    state: row.state,
    provider: row.provider,
    providerStatus:
      row.state === 'created' ? (row.provider === 'local_test' ? 'approved' : 'pending') : null,
    simulated: true,
    providerPaymentId: row.provider_payment_id,
    pixCode: row.pix_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function completeLocalTestPayment(id: string): Promise<Payment> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const order = await client.query(
      `UPDATE orders SET status = 'paid', updated_at = NOW()
       WHERE status = 'pending_payment'
         AND id = (SELECT order_id FROM payments WHERE id = $1 AND state = 'creating')
       RETURNING id`,
      [id],
    );
    if (order.rowCount !== 1) throw new Error('Order could not be marked as paid');
    const payment = await client.query<PaymentRow>(
      `UPDATE payments SET state = 'created', provider = 'local_test',
       provider_payment_id = $2, updated_at = NOW()
       WHERE id = $1 AND state = 'creating' RETURNING *`,
      [id, `local_test_${randomUUID()}`],
    );
    if (!payment.rows[0]) throw new Error('Payment could not be completed');
    await client.query('COMMIT');
    return mapPayment(payment.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function reservePayment(userId: string, orderId: string): Promise<Payment | null> {
  const { rows } = await pool.query<PaymentRow>(
    `INSERT INTO payments (order_id, amount, state)
     SELECT id, total_amount, 'creating' FROM orders
     WHERE id = $1 AND user_id = $2 AND status = 'pending_payment' AND total_amount > 0
     ON CONFLICT (order_id) DO NOTHING RETURNING *`,
    [orderId, userId],
  );
  return rows[0] ? mapPayment(rows[0]) : null;
}

export async function findPayment(userId: string, orderId: string): Promise<Payment | null> {
  const { rows } = await pool.query<PaymentRow>(
    `SELECT payments.* FROM payments JOIN orders ON orders.id = payments.order_id
     WHERE orders.user_id = $1 AND orders.id = $2`,
    [userId, orderId],
  );
  return rows[0] ? mapPayment(rows[0]) : null;
}

export async function completePayment(id: string, result: GatewayPayment): Promise<Payment> {
  const { rows } = await pool.query<PaymentRow>(
    `UPDATE payments SET state = 'created', provider_payment_id = $2, pix_code = $3, updated_at = NOW()
     WHERE id = $1 AND state = 'creating' RETURNING *`,
    [id, result.providerPaymentId, result.pixCode],
  );
  if (!rows[0]) throw new Error('Payment could not be completed');
  return mapPayment(rows[0]);
}

export async function markPaymentUnknown(id: string): Promise<void> {
  const result = await pool.query(
    `UPDATE payments SET state = 'unknown', updated_at = NOW()
     WHERE id = $1 AND state = 'creating'`,
    [id],
  );
  if (result.rowCount !== 1) throw new Error('Payment attempt could not be marked unknown');
}
