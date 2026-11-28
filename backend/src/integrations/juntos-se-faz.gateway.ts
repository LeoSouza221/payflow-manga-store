import { config } from '../config/config.js';
import {
  PaymentGatewayResponseError,
  PaymentGatewayTimeoutError,
  PaymentGatewayUnavailableError,
} from '../errors/payment.errors.js';
import type { GatewayPayment, PaymentGateway } from '../types/payment.js';

const endpoint = 'https://www.juntosefaz.com.br/gateway/api/v1/payments';
const maxBytes = 32 * 1024;

export function isAmountSupported(cents: number): boolean {
  if (!Number.isSafeInteger(cents) || cents <= 0) return false;
  const [whole, fraction = ''] = String(cents / 100).split('.');
  if (!whole || !/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return false;
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2)) === BigInt(cents);
}

export class JuntosSeFazGateway implements PaymentGateway {
  constructor(
    private readonly token: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async create(amountInCents: number, reference: string): Promise<GatewayPayment> {
    const amount = amountInCents / 100;
    if (!isAmountSupported(amountInCents)) {
      throw new PaymentGatewayResponseError('Amount cannot be represented by the provider');
    }

    try {
      const response = await this.fetcher(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, currency: 'BRL', reference, method: 'pix' }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (response.status !== 201) {
        throw new PaymentGatewayUnavailableError('Gateway did not create a simulated payment');
      }
      const reader = response.body?.getReader();
      if (!reader) throw new PaymentGatewayResponseError('Gateway response has no body');
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > maxBytes) {
            await reader.cancel();
            throw new PaymentGatewayResponseError('Gateway response is too large');
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      let data: unknown;
      try {
        data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch (error) {
        throw new PaymentGatewayResponseError('Invalid gateway JSON', { cause: error });
      }
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        throw new PaymentGatewayResponseError('Invalid gateway response');
      }
      const value = data as Record<string, unknown>;
      if (
        typeof value.id !== 'string' ||
        value.id.length === 0 ||
        value.id.length > 255 ||
        typeof value.pix_code !== 'string' ||
        value.pix_code.length === 0 ||
        value.pix_code.length > 4096 ||
        value.type !== 'payments' ||
        value.status !== 'pending' ||
        value.environment !== 'staging' ||
        value.simulated !== true ||
        value.currency !== 'BRL' ||
        value.method !== 'pix' ||
        value.reference !== reference ||
        value.amount !== amount
      ) {
        throw new PaymentGatewayResponseError('Unexpected gateway response');
      }
      return { providerPaymentId: value.id, pixCode: value.pix_code };
    } catch (error) {
      if (
        error instanceof PaymentGatewayResponseError ||
        error instanceof PaymentGatewayUnavailableError
      ) {
        throw error;
      }
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new PaymentGatewayTimeoutError('Gateway request timed out', { cause: error });
      }
      throw new PaymentGatewayUnavailableError('Gateway request failed', { cause: error });
    }
  }
}

export const juntosSeFazGateway =
  config.nodeEnv !== 'production' && config.juntosSeFazApiKey
    ? new JuntosSeFazGateway(config.juntosSeFazApiKey)
    : null;
