import { config } from '../config/config.js';
import { OrderNotFoundError } from '../errors/order.errors.js';
import {
  InvalidPaymentInputError,
  PaymentConflictError,
  PaymentGatewayUnavailableError,
  PaymentNotFoundError,
} from '../errors/payment.errors.js';
import { isAmountSupported, juntosSeFazGateway } from '../integrations/juntos-se-faz.gateway.js';
import { findOrders } from '../repositories/order.repository.js';
import {
  completeLocalTestPayment,
  completePayment,
  findPayment,
  markPaymentUnknown,
  reservePayment,
} from '../repositories/payment.repository.js';
import type { Payment } from '../types/payment.js';

export async function createPayment(
  userId: string,
  orderId: string,
  body: unknown,
): Promise<Payment> {
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length
  ) {
    throw new InvalidPaymentInputError();
  }
  const [order] = await findOrders(userId, orderId);
  if (!order) throw new OrderNotFoundError();
  const existing = await findPayment(userId, orderId);
  if (existing?.state === 'created') return existing;
  if (existing) throw new PaymentConflictError('Payment attempt needs review');
  if (order.status !== 'pending_payment' || order.totalAmount <= 0)
    throw new PaymentConflictError();
  if (!isAmountSupported(order.totalAmount))
    throw new InvalidPaymentInputError('Unsupported amount');
  if (!config.paymentTestMode && !juntosSeFazGateway)
    throw new PaymentGatewayUnavailableError('Staging gateway not configured');
  const payment = await reservePayment(userId, orderId);
  if (!payment) {
    const current = await findPayment(userId, orderId);
    if (current?.state === 'created') return current;
    throw new PaymentConflictError('Payment attempt already exists or order is not eligible');
  }
  try {
    if (config.paymentTestMode) return await completeLocalTestPayment(payment.id);
    if (!juntosSeFazGateway) throw new PaymentGatewayUnavailableError();
    const result = await juntosSeFazGateway.create(payment.amount, orderId);
    return await completePayment(payment.id, result);
  } catch (error) {
    await markPaymentUnknown(payment.id);
    throw error;
  }
}

export async function getPayment(userId: string, orderId: string): Promise<Payment> {
  const payment = await findPayment(userId, orderId);
  if (!payment) throw new PaymentNotFoundError();
  return payment;
}
