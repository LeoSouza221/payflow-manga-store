import type { ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InvalidMangaQueryError,
  MangaDexResponseError,
  MangaDexTimeoutError,
  MangaDexUnavailableError,
  MangaNotFoundError,
} from '../errors/manga.errors.js';
import * as service from '../services/manga.service.js';
import {
  getMangaController,
  getMangaCoverController,
  listMangasController,
} from './manga.controller.js';

vi.mock('../services/manga.service.js', () => ({
  listMangas: vi.fn(),
  getManga: vi.fn(),
  getMangaCover: vi.fn(),
}));

const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
const manga = {
  id: 'id',
  title: 'Example',
  description: null,
  coverUrl: null,
  authors: [],
  artists: [],
  tags: [],
  status: 'ongoing',
  priceInCents: 2990,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(service.listMangas).mockResolvedValue({
    data: [manga],
    limit: 10,
    offset: 0,
    total: 1,
  });
  vi.mocked(service.getManga).mockResolvedValue(manga);
  vi.mocked(service.getMangaCover).mockResolvedValue({
    contentType: 'image/png',
    body: Buffer.from('image'),
  });
});

describe('manga controllers', () => {
  it('returns list and detail JSON', async () => {
    const query = new URLSearchParams('title=test');
    await listMangasController(response, query);
    expect(service.listMangas).toHaveBeenCalledWith(query);
    expect(response.end).toHaveBeenLastCalledWith(
      JSON.stringify({ data: [manga], limit: 10, offset: 0, total: 1 }),
    );
    await getMangaController(response, 'id');
    expect(response.end).toHaveBeenLastCalledWith(JSON.stringify({ manga }));
  });

  it('returns image bytes with a safe content type', async () => {
    await getMangaCoverController(response, 'id');
    expect(response.writeHead).toHaveBeenCalledWith(
      200,
      expect.objectContaining({
        'Content-Type': 'image/png',
        'X-Content-Type-Options': 'nosniff',
      }),
    );
    expect(response.end).toHaveBeenCalledWith(Buffer.from('image'));
  });

  it.each([
    [new InvalidMangaQueryError(), 400],
    [new MangaNotFoundError(), 404],
    [new MangaDexResponseError(), 502],
    [new MangaDexUnavailableError(), 503],
    [new MangaDexTimeoutError(), 504],
  ])('maps known errors without exposing upstream details', async (error, status) => {
    vi.mocked(service.getManga).mockRejectedValueOnce(error);
    await getMangaController(response, 'id');
    expect(response.writeHead).toHaveBeenCalledWith(status, expect.anything());
  });

  it('propagates unexpected errors to the global error handler', async () => {
    const error = new Error('unexpected');
    vi.mocked(service.listMangas).mockRejectedValueOnce(error);
    await expect(listMangasController(response, new URLSearchParams())).rejects.toBe(error);
  });
});
