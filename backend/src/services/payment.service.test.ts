import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderNotFoundError } from '../errors/order.errors.js';
import {
  InvalidPaymentInputError,
  PaymentConflictError,
  PaymentGatewayTimeoutError,
  PaymentGatewayUnavailableError,
  PaymentNotFoundError,
} from '../errors/payment.errors.js';
import { isAmountSupported, juntosSeFazGateway } from '../integrations/juntos-se-faz.gateway.js';
import { config } from '../config/config.js';
import { findOrders } from '../repositories/order.repository.js';
import {
  completePayment,
  completeLocalTestPayment,
  findPayment,
  markPaymentUnknown,
  reservePayment,
} from '../repositories/payment.repository.js';
import { createPayment, getPayment } from './payment.service.js';
import type { Order } from '../types/order.js';
import type { Payment } from '../types/payment.js';

const { gateway, gatewayConfig, supported } = vi.hoisted(() => ({
  gateway: { create: vi.fn() },
  gatewayConfig: { enabled: true },
  supported: vi.fn(),
}));
vi.mock('../integrations/juntos-se-faz.gateway.js', () => ({
  get juntosSeFazGateway() {
    return gatewayConfig.enabled ? gateway : null;
  },
  isAmountSupported: supported,
}));
vi.mock('../repositories/order.repository.js', () => ({ findOrders: vi.fn() }));
vi.mock('../repositories/payment.repository.js', () => ({
  reservePayment: vi.fn(),
  findPayment: vi.fn(),
  completePayment: vi.fn(),
  completeLocalTestPayment: vi.fn(),
  markPaymentUnknown: vi.fn(),
}));
const order: Order = {
  id: 'order',
  status: 'pending_payment',
  totalAmount: 2990,
  subtotalAmount: 2990,
  currency: 'BRL',
  createdAt: new Date(),
  updatedAt: new Date(),
  items: [],
};
const payment: Payment = {
  id: 'payment',
  orderId: 'order',
  amount: 2990,
  state: 'creating',
  provider: 'juntos_se_faz',
  providerStatus: null,
  simulated: true,
  providerPaymentId: null,
  pixCode: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};
const result = { providerPaymentId: 'payments_id', pixCode: 'simulated' };

beforeEach(() => {
  vi.resetAllMocks();
  gatewayConfig.enabled = true;
  config.paymentTestMode = false;
  vi.mocked(findOrders).mockResolvedValue([order]);
  vi.mocked(isAmountSupported).mockReturnValue(true);
  vi.mocked(findPayment).mockResolvedValue(null);
  vi.mocked(reservePayment).mockResolvedValue(payment);
  vi.mocked(juntosSeFazGateway!.create).mockResolvedValue(result);
  vi.mocked(completePayment).mockResolvedValue({ ...payment, state: 'created', ...result });
});

describe('payment service', () => {
  it('uses the server-owned order amount and records the simulated gateway response', async () => {
    await expect(createPayment('user', 'order', {})).resolves.toMatchObject({ state: 'created' });
    expect(findOrders).toHaveBeenCalledWith('user', 'order');
    expect(reservePayment).toHaveBeenCalledWith('user', 'order');
    expect(juntosSeFazGateway!.create).toHaveBeenCalledWith(2990, 'order');
    expect(completePayment).toHaveBeenCalledWith('payment', result);
  });

  it('completes local test payments without a configured gateway', async () => {
    config.paymentTestMode = true;
    gatewayConfig.enabled = false;
    const approved: Payment = {
      ...payment,
      state: 'created',
      provider: 'local_test',
      providerStatus: 'approved',
    };
    vi.mocked(completeLocalTestPayment).mockResolvedValueOnce(approved);
    await expect(createPayment('user', 'order', {})).resolves.toEqual(approved);
    expect(completeLocalTestPayment).toHaveBeenCalledWith('payment');
    expect(gateway.create).not.toHaveBeenCalled();
    expect(completePayment).not.toHaveBeenCalled();
  });

  it.each([null, [], { amount: 1 }, { status: 'approved' }])(
    'rejects client-supplied payment values %#',
    async (body) => {
      await expect(createPayment('user', 'order', body)).rejects.toBeInstanceOf(
        InvalidPaymentInputError,
      );
      expect(findOrders).not.toHaveBeenCalled();
    },
  );

  it('does not access another user order', async () => {
    vi.mocked(findOrders).mockResolvedValueOnce([]);
    await expect(createPayment('user', 'foreign', {})).rejects.toBeInstanceOf(OrderNotFoundError);
    expect(reservePayment).not.toHaveBeenCalled();
  });

  it('rejects amounts that cannot be represented before reserving an attempt', async () => {
    vi.mocked(isAmountSupported).mockReturnValueOnce(false);
    await expect(createPayment('user', 'order', {})).rejects.toBeInstanceOf(
      InvalidPaymentInputError,
    );
    expect(reservePayment).not.toHaveBeenCalled();
  });

  it('rejects ineligible orders and missing staging configuration without reserving', async () => {
    vi.mocked(findOrders).mockResolvedValueOnce([{ ...order, status: 'paid' }]);
    await expect(createPayment('user', 'order', {})).rejects.toBeInstanceOf(PaymentConflictError);
    gatewayConfig.enabled = false;
    await expect(createPayment('user', 'order', {})).rejects.toBeInstanceOf(
      PaymentGatewayUnavailableError,
    );
    expect(reservePayment).not.toHaveBeenCalled();
  });

  it('returns an existing result without another gateway request', async () => {
    const existing = { ...payment, state: 'created' as const, ...result };
    vi.mocked(findPayment).mockResolvedValueOnce(existing);
    await expect(createPayment('user', 'order', {})).resolves.toEqual(existing);
    expect(juntosSeFazGateway!.create).not.toHaveBeenCalled();
  });

  it.each(['creating', 'unknown'] as const)('blocks another attempt in %s state', async (state) => {
    vi.mocked(findPayment).mockResolvedValueOnce({ ...payment, state });
    await expect(createPayment('user', 'order', {})).rejects.toBeInstanceOf(PaymentConflictError);
    expect(juntosSeFazGateway!.create).not.toHaveBeenCalled();
  });

  it('does not retry after an ambiguous provider timeout', async () => {
    vi.mocked(juntosSeFazGateway!.create).mockRejectedValueOnce(new PaymentGatewayTimeoutError());
    await expect(createPayment('user', 'order', {})).rejects.toBeInstanceOf(
      PaymentGatewayTimeoutError,
    );
    expect(markPaymentUnknown).toHaveBeenCalledWith('payment');
    expect(completePayment).not.toHaveBeenCalled();
  });

  it('handles concurrent reservations without issuing another request', async () => {
    vi.mocked(reservePayment).mockResolvedValueOnce(null);
    vi.mocked(findPayment).mockResolvedValueOnce(null).mockResolvedValueOnce(payment);
    await expect(createPayment('user', 'order', {})).rejects.toBeInstanceOf(PaymentConflictError);
    expect(juntosSeFazGateway!.create).not.toHaveBeenCalled();
  });

  it('returns a payment completed concurrently without issuing another request', async () => {
    const existing = {
      ...payment,
      state: 'created' as const,
      providerStatus: 'pending' as const,
      ...result,
    };
    vi.mocked(reservePayment).mockResolvedValueOnce(null);
    vi.mocked(findPayment).mockResolvedValueOnce(null).mockResolvedValueOnce(existing);
    await expect(createPayment('user', 'order', {})).resolves.toEqual(existing);
    expect(gateway.create).not.toHaveBeenCalled();
  });

  it('only reads local payments belonging to the caller', async () => {
    await expect(getPayment('user', 'other')).rejects.toBeInstanceOf(PaymentNotFoundError);
    expect(findPayment).toHaveBeenCalledWith('user', 'other');
    vi.mocked(findPayment).mockResolvedValueOnce(payment);
    await expect(getPayment('user', 'order')).resolves.toEqual(payment);
  });
});
