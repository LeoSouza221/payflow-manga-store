import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidMangaQueryError, MangaNotFoundError } from '../errors/manga.errors.js';
import { mangaDexClient } from '../integrations/mangadex.client.js';
import { hasCoverSnapshot } from '../repositories/order.repository.js';
import { getManga, getMangaCover, getMangaCoverVersion, listMangas } from './manga.service.js';

vi.mock('../integrations/mangadex.client.js', () => ({
  mangaDexClient: { list: vi.fn(), get: vi.fn(), cover: vi.fn(), coverVersion: vi.fn() },
}));
vi.mock('../repositories/order.repository.js', () => ({ hasCoverSnapshot: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

describe('manga service', () => {
  it('normalizes search parameters before calling the external client', async () => {
    const page = { data: [], limit: 25, offset: 50, total: 0 };
    vi.mocked(mangaDexClient.list).mockResolvedValue(page);
    await expect(
      listMangas(new URLSearchParams('title=%20Manga%20&limit=25&offset=50&status=ongoing')),
    ).resolves.toEqual(page);
    expect(mangaDexClient.list).toHaveBeenCalledWith({
      title: 'Manga',
      status: 'ongoing',
      limit: 25,
      offset: 50,
    });
  });

  it('uses default pagination without search filters', async () => {
    await listMangas(new URLSearchParams());
    expect(mangaDexClient.list).toHaveBeenCalledWith({ limit: 10, offset: 0 });
  });

  it('accepts a pagination window ending at the provider limit', async () => {
    await listMangas(new URLSearchParams('offset=9999&limit=1'));
    expect(mangaDexClient.list).toHaveBeenCalledWith({ limit: 1, offset: 9999 });
  });

  it.each([
    'limit=0',
    'limit=101',
    'limit=1.5',
    'offset=-1',
    'offset=10001',
    'offset=10000&limit=1',
    'offset=9999&limit=2',
    'title=%20',
    `title=${'a'.repeat(101)}`,
    'status=unknown',
    'unknown=1',
    'limit=1&limit=2',
  ])('rejects invalid query %s before the external call', (query) => {
    expect(() => listMangas(new URLSearchParams(query))).toThrow(InvalidMangaQueryError);
    expect(mangaDexClient.list).not.toHaveBeenCalled();
  });

  it('delegates detail and cover retrieval and propagates errors', async () => {
    const error = new Error('unavailable');
    vi.mocked(mangaDexClient.get).mockRejectedValueOnce(error);
    await expect(getManga('id')).rejects.toBe(error);
    await getMangaCover('id');
    expect(mangaDexClient.cover).toHaveBeenCalledWith('id');
  });

  it('only serves a historical cover that is present in an order snapshot', async () => {
    vi.mocked(hasCoverSnapshot).mockResolvedValueOnce(true);
    await getMangaCoverVersion('manga-id', 'original.png');
    expect(hasCoverSnapshot).toHaveBeenCalledWith(
      'manga-id',
      '/api/mangas/manga-id/covers/original.png',
    );
    expect(mangaDexClient.coverVersion).toHaveBeenCalledWith('manga-id', 'original.png');
    vi.mocked(hasCoverSnapshot).mockResolvedValueOnce(false);
    await expect(getMangaCoverVersion('manga-id', 'other.png')).rejects.toBeInstanceOf(
      MangaNotFoundError,
    );
    expect(mangaDexClient.coverVersion).toHaveBeenCalledOnce();
  });
});
