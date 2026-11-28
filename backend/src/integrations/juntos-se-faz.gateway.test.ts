import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PaymentGatewayResponseError,
  PaymentGatewayTimeoutError,
  PaymentGatewayUnavailableError,
} from '../errors/payment.errors.js';
import { isAmountSupported, JuntosSeFazGateway } from './juntos-se-faz.gateway.js';

vi.mock('../config/config.js', () => ({ config: { nodeEnv: 'test', juntosSeFazApiKey: null } }));
const fetcher = vi.fn<typeof fetch>();
const gateway = new JuntosSeFazGateway('test-token', fetcher);
const answer = {
  id: 'payments_example',
  type: 'payments',
  status: 'pending',
  environment: 'staging',
  simulated: true,
  amount: 29.9,
  currency: 'BRL',
  reference: 'order-id',
  method: 'pix',
  pix_code: 'SIMULATED_PIX_NOT_PAYABLE_example',
};

beforeEach(() => {
  vi.resetAllMocks();
  fetcher.mockResolvedValue(new Response(JSON.stringify(answer), { status: 201 }));
});

describe('Juntos Se Faz staging adapter', () => {
  it('refuses amounts that lose cents when encoded as a JSON number', () => {
    expect(isAmountSupported(2990)).toBe(true);
    expect(isAmountSupported(1)).toBe(true);
    expect(isAmountSupported(Number.MAX_SAFE_INTEGER)).toBe(false);
    expect(isAmountSupported(0)).toBe(false);
  });
  it('sends the documented request and returns only confirmed simulated data', async () => {
    await expect(gateway.create(2990, 'order-id')).resolves.toEqual({
      providerPaymentId: answer.id,
      pixCode: answer.pix_code,
    });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://www.juntosefaz.com.br/gateway/api/v1/payments');
    expect(options).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      redirect: 'error',
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      amount: 29.9,
      currency: 'BRL',
      reference: 'order-id',
      method: 'pix',
    });
  });

  it.each([
    { ...answer, simulated: false },
    { ...answer, environment: 'production' },
    { ...answer, reference: 'other' },
    { ...answer, amount: 1 },
    { ...answer, status: 'approved' },
    { ...answer, pix_code: '' },
    { ...answer, currency: 'USD' },
    { ...answer, id: '' },
  ])('rejects inconsistent provider response %#', async (value) => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(value), { status: 201 }));
    await expect(gateway.create(2990, 'order-id')).rejects.toBeInstanceOf(
      PaymentGatewayResponseError,
    );
  });

  it('handles invalid and oversized responses and invalid amounts', async () => {
    fetcher.mockResolvedValueOnce(new Response('{', { status: 201 }));
    await expect(gateway.create(2990, 'order-id')).rejects.toBeInstanceOf(
      PaymentGatewayResponseError,
    );
    fetcher.mockResolvedValueOnce(new Response('x'.repeat(32769), { status: 201 }));
    await expect(gateway.create(2990, 'order-id')).rejects.toBeInstanceOf(
      PaymentGatewayResponseError,
    );
    await expect(gateway.create(0, 'order-id')).rejects.toBeInstanceOf(PaymentGatewayResponseError);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('maps HTTP failures, network errors and timeouts without retrying', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(gateway.create(2990, 'order-id')).rejects.toBeInstanceOf(
      PaymentGatewayUnavailableError,
    );
    fetcher.mockRejectedValueOnce(new TypeError('network'));
    await expect(gateway.create(2990, 'order-id')).rejects.toBeInstanceOf(
      PaymentGatewayUnavailableError,
    );
    fetcher.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    await expect(gateway.create(2990, 'order-id')).rejects.toBeInstanceOf(
      PaymentGatewayTimeoutError,
    );
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
