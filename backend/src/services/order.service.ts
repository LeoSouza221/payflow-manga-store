import { InvalidOrderError, OrderNotFoundError } from '../errors/order.errors.js';
import { mangaDexClient } from '../integrations/mangadex.client.js';
import { findOrders, saveOrder } from '../repositories/order.repository.js';
import type { OrderItemInput, OrderItemSnapshot } from '../types/order.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validate(body: unknown): OrderItemInput[] {
  if (!isObject(body) || Object.keys(body).some((key) => key !== 'items')) {
    throw new InvalidOrderError();
  }
  if (!Array.isArray(body.items) || body.items.length === 0) throw new InvalidOrderError();
  const quantities = new Map<string, number>();
  for (const item of body.items) {
    if (
      !isObject(item) ||
      Object.keys(item).some((key) => key !== 'mangaId' && key !== 'quantity') ||
      typeof item.mangaId !== 'string' ||
      !uuid.test(item.mangaId) ||
      typeof item.quantity !== 'number' ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      throw new InvalidOrderError();
    }
    const id = item.mangaId.toLowerCase();
    const quantity = (quantities.get(id) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(quantity)) throw new InvalidOrderError();
    quantities.set(id, quantity);
  }
  return Array.from(quantities, ([mangaId, quantity]) => ({ mangaId, quantity }));
}

export async function createOrder(userId: string, body: unknown) {
  const input = validate(body);
  const mangas = await mangaDexClient.getMany(input.map((item) => item.mangaId));
  const byId = new Map(mangas.map((manga) => [manga.id.toLowerCase(), manga]));
  let total = 0;
  const items: OrderItemSnapshot[] = input.map(({ mangaId, quantity }) => {
    const manga = byId.get(mangaId);
    if (!manga) throw new Error('Missing validated manga');
    const subtotalAmount = manga.priceInCents * quantity;
    total += subtotalAmount;
    if (!Number.isSafeInteger(subtotalAmount) || !Number.isSafeInteger(total)) {
      throw new InvalidOrderError('Order amount exceeds numeric limits');
    }
    return {
      mangaId,
      quantity,
      title: manga.title,
      coverUrl: manga.coverUrl,
      unitPrice: manga.priceInCents,
      subtotalAmount,
    };
  });
  return saveOrder(userId, items, total);
}

export function listOrders(userId: string) {
  return findOrders(userId);
}

export async function getOrder(userId: string, orderId: string) {
  const [order] = await findOrders(userId, orderId);
  if (!order) throw new OrderNotFoundError();
  return order;
}
