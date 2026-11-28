import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/config.js', () => ({
  config: { mangaDexBaseUrl: 'https://api.mangadex.org' },
}));
vi.mock('../src/routes/auth.routes.js', () => ({ authRoutes: vi.fn() }));
vi.mock('../src/routes/user.routes.js', () => ({ userRoutes: vi.fn() }));
vi.mock('../src/routes/order.routes.js', () => ({ orderRoutes: vi.fn() }));
vi.mock('../src/repositories/order.repository.js', () => ({ hasCoverSnapshot: vi.fn() }));

const realFetch = globalThis.fetch;
const externalFetch = vi.fn<typeof fetch>();
const id = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const manga = {
  id,
  type: 'manga',
  attributes: {
    title: { en: 'Example' },
    description: { en: 'Demo description' },
    status: 'ongoing',
    contentRating: 'safe',
    tags: [],
  },
  relationships: [{ type: 'cover_art', attributes: { fileName: 'cover.png' } }],
};
let server: Server;
let baseUrl: string;

beforeEach(async () => {
  vi.resetModules();
  externalFetch.mockReset();
  vi.stubGlobal('fetch', externalFetch);
  const { createApp } = await import('../src/app.js');
  server = createApp('http://localhost:5173');
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  vi.unstubAllGlobals();
  if (server?.listening) {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

describe('public catalog HTTP integration', () => {
  it('lists mangas and rejects invalid input without calling the provider', async () => {
    externalFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ result: 'ok', data: [manga], limit: 10, offset: 0, total: 1 })),
    );
    const response = await realFetch(`${baseUrl}/api/mangas?title=Example`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: [{ id, title: 'Example', priceInCents: 2990, coverUrl: `/api/mangas/${id}/cover` }],
      total: 1,
    });
    const bad = await realFetch(`${baseUrl}/api/mangas?limit=101`);
    expect(bad.status).toBe(400);
    expect(externalFetch).toHaveBeenCalledTimes(1);
  });

  it('returns a detail and its cover without requiring authentication', async () => {
    externalFetch.mockResolvedValue(new Response(JSON.stringify({ result: 'ok', data: manga })));
    const detail = await realFetch(`${baseUrl}/api/mangas/${id}`);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ manga: { id, title: 'Example' } });
    externalFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ result: 'ok', data: manga })),
    );
    externalFetch.mockResolvedValueOnce(
      new Response(Buffer.from('image bytes'), { headers: { 'Content-Type': 'image/png' } }),
    );
    const cover = await realFetch(`${baseUrl}/api/mangas/${id}/cover`);
    expect(cover.status).toBe(200);
    expect(cover.headers.get('content-type')).toBe('image/png');
    expect(await cover.text()).toBe('image bytes');
  });

  it('translates provider failures and validates route paths', async () => {
    externalFetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    expect((await realFetch(`${baseUrl}/api/mangas`)).status).toBe(503);
    expect((await realFetch(`${baseUrl}/api/mangas/not-a-uuid`)).status).toBe(400);
    expect((await realFetch(`${baseUrl}/api/mangas`, { method: 'POST' })).status).toBe(405);
  });

  it('serves a historical cover without fetching current metadata', async () => {
    const { hasCoverSnapshot } = await import('../src/repositories/order.repository.js');
    vi.mocked(hasCoverSnapshot).mockResolvedValueOnce(true);
    externalFetch.mockResolvedValueOnce(
      new Response('old image', { headers: { 'Content-Type': 'image/png' } }),
    );
    const response = await realFetch(`${baseUrl}/api/mangas/${id}/covers/old.png`);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('old image');
    expect(externalFetch).toHaveBeenCalledOnce();
    expect(String(externalFetch.mock.calls[0]?.[0])).toBe(
      `https://uploads.mangadex.org/covers/${id}/old.png`,
    );
  });

  it('does not proxy a historical cover that was not recorded in an order', async () => {
    const { hasCoverSnapshot } = await import('../src/repositories/order.repository.js');
    vi.mocked(hasCoverSnapshot).mockResolvedValueOnce(false);
    const response = await realFetch(`${baseUrl}/api/mangas/${id}/covers/other.png`);
    expect(response.status).toBe(404);
    expect(externalFetch).not.toHaveBeenCalled();
  });
});
