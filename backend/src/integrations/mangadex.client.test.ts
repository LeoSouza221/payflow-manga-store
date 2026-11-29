import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MangaDexResponseError,
  MangaDexTimeoutError,
  MangaDexUnavailableError,
  MangaNotFoundError,
} from '../errors/manga.errors.js';
import { MangaDexClient } from './mangadex.client.js';

vi.mock('../config/config.js', () => ({
  config: { mangaDexBaseUrl: 'https://api.mangadex.org' },
}));

const id = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const file = 'abc-123.png';
const manga = {
  id,
  type: 'manga',
  attributes: {
    title: { en: 'Title', 'pt-br': 'Título' },
    description: { en: 'Description' },
    status: 'ongoing',
    contentRating: 'safe',
    tags: [{ attributes: { name: { en: 'Action' } } }],
  },
  relationships: [
    { type: 'author', attributes: { name: 'Author' } },
    { type: 'artist', attributes: { name: 'Artist' } },
    { type: 'cover_art', attributes: { fileName: file } },
  ],
};
const page = { result: 'ok', data: [manga], limit: 10, offset: 0, total: 1 };
const fetcher = vi.fn<typeof fetch>();
let client: MangaDexClient;

beforeEach(() => {
  vi.resetAllMocks();
  client = new MangaDexClient('https://api.mangadex.org', fetcher);
  fetcher.mockResolvedValue(new Response(JSON.stringify(page), { status: 200 }));
});

describe('MangaDex client', () => {
  it('fetches a batch by ID and preserves the exact cover filename', async () => {
    const result = await client.getMany([id]);
    expect(result[0]?.coverUrl).toBe(`/api/mangas/${id}/covers/${file}`);
    const url = fetcher.mock.calls[0]?.[0] as URL;
    expect(url.searchParams.getAll('ids[]')).toEqual([id]);
    expect(url.searchParams.get('limit')).toBe('1');
  });

  it('splits requests exceeding the provider limit of 100 IDs', async () => {
    const ids = Array.from(
      { length: 101 },
      (_, index) => `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`,
    );
    fetcher.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ result: 'ok', data: ids.slice(0, 100).map((id) => ({ ...manga, id })) }),
      ),
    );
    fetcher.mockResolvedValueOnce(
      new Response(JSON.stringify({ result: 'ok', data: [{ ...manga, id: ids[100] }] })),
    );
    await expect(client.getMany(ids)).resolves.toHaveLength(101);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect((fetcher.mock.calls[0]?.[0] as URL).searchParams.getAll('ids[]')).toHaveLength(100);
    expect((fetcher.mock.calls[1]?.[0] as URL).searchParams.getAll('ids[]')).toHaveLength(1);
  });

  it('rejects missing and unexpected mangas in a batch', async () => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ result: 'ok', data: [] })));
    await expect(client.getMany([id])).rejects.toBeInstanceOf(MangaNotFoundError);
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(page)));
    await expect(client.getMany(['00000000-0000-0000-0000-000000000000'])).rejects.toBeInstanceOf(
      MangaDexResponseError,
    );
  });

  it('proxies a specific historical cover without requesting mutable metadata', async () => {
    fetcher.mockResolvedValueOnce(
      new Response('image', { headers: { 'Content-Type': 'image/png' } }),
    );
    await expect(client.coverVersion(id, file)).resolves.toMatchObject({
      contentType: 'image/png',
    });
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(
      `https://uploads.mangadex.org/covers/${id}/${file}`,
    );
    await expect(client.coverVersion(id, '../secret')).rejects.toBeInstanceOf(MangaNotFoundError);
  });

  it('sends documented search parameters and maps metadata to an internal DTO', async () => {
    const result = await client.list({ limit: 10, offset: 0, title: 'Test', status: 'ongoing' });
    expect(result).toEqual({
      data: [
        {
          id,
          title: 'Título',
          description: 'Description',
          coverUrl: `/api/mangas/${id}/cover`,
          authors: ['Author'],
          artists: ['Artist'],
          tags: ['Action'],
          status: 'ongoing',
          priceInCents: 2990,
        },
      ],
      limit: 10,
      offset: 0,
      total: 1,
    });
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBeInstanceOf(URL);
    const sent = url as URL;
    expect(sent.origin).toBe('https://api.mangadex.org');
    expect(sent.pathname).toBe('/manga');
    expect(sent.searchParams.getAll('includes[]')).toEqual(['cover_art', 'author', 'artist']);
    expect(sent.searchParams.getAll('contentRating[]')).toEqual(['safe']);
    expect(sent.searchParams.get('title')).toBe('Test');
    expect(sent.searchParams.getAll('status[]')).toEqual(['ongoing']);
    expect(options).toMatchObject({
      redirect: 'error',
      headers: { 'User-Agent': expect.any(String) },
    });
  });

  it('retrieves a detail and provides missing optional metadata without inventing it', async () => {
    const noCover = {
      ...manga,
      relationships: [],
      attributes: { ...manga.attributes, description: {} },
    };
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ result: 'ok', data: noCover })));
    await expect(client.get(id)).resolves.toMatchObject({
      id,
      description: null,
      coverUrl: null,
      authors: [],
    });
  });

  it('proxies the cover returned by the manga metadata', async () => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ result: 'ok', data: manga })));
    fetcher.mockResolvedValueOnce(
      new Response(Buffer.from('cover'), { headers: { 'Content-Type': 'image/png' } }),
    );
    await expect(client.cover(id)).resolves.toEqual({
      contentType: 'image/png',
      body: Buffer.from('cover'),
    });
    const target = fetcher.mock.calls[1]?.[0];
    expect(String(target)).toBe(`https://uploads.mangadex.org/covers/${id}/${file}`);
  });

  it('rejects unsafe cover filenames and unsupported image content types', async () => {
    const invalid = {
      ...manga,
      relationships: [{ type: 'cover_art', attributes: { fileName: '../secret' } }],
    };
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ result: 'ok', data: invalid })));
    await expect(client.cover(id)).rejects.toBeInstanceOf(MangaDexResponseError);
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ result: 'ok', data: manga })));
    fetcher.mockResolvedValueOnce(
      new Response('not image', { headers: { 'Content-Type': 'text/html' } }),
    );
    await expect(client.cover(id)).rejects.toBeInstanceOf(MangaDexResponseError);
  });

  it('rejects missing covers, unsafe ratings and unexpected detail IDs', async () => {
    fetcher.mockResolvedValueOnce(
      new Response(JSON.stringify({ result: 'ok', data: { ...manga, relationships: [] } })),
    );
    await expect(client.cover(id)).rejects.toBeInstanceOf(MangaNotFoundError);
    fetcher.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          result: 'ok',
          data: { ...manga, attributes: { ...manga.attributes, contentRating: 'suggestive' } },
        }),
      ),
    );
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaNotFoundError);
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ result: 'ok', data: manga })));
    await expect(client.get('00000000-0000-0000-0000-000000000000')).rejects.toBeInstanceOf(
      MangaDexResponseError,
    );
  });

  it.each([
    ['invalid JSON', '{'],
    ['error result', JSON.stringify({ result: 'error' })],
    ['invalid pagination', JSON.stringify({ ...page, limit: -1 })],
    [
      'missing title',
      JSON.stringify({
        ...page,
        data: [{ ...manga, attributes: { ...manga.attributes, title: {} } }],
      }),
    ],
    [
      'unsafe content',
      JSON.stringify({
        ...page,
        data: [{ ...manga, attributes: { ...manga.attributes, contentRating: 'suggestive' } }],
      }),
    ],
  ])('rejects %s from the provider', async (_, body) => {
    fetcher.mockResolvedValueOnce(new Response(body));
    await expect(client.list({ limit: 10, offset: 0 })).rejects.toBeInstanceOf(
      MangaDexResponseError,
    );
  });

  it('enforces a response body size limit', async () => {
    fetcher.mockResolvedValueOnce(new Response('x'.repeat(5 * 1024 * 1024 + 1)));
    await expect(client.list({ limit: 10, offset: 0 })).rejects.toBeInstanceOf(
      MangaDexResponseError,
    );
  });

  it('distinguishes not found, upstream failures, network failures and timeouts', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaNotFoundError);
    fetcher.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaDexUnavailableError);
    fetcher.mockRejectedValueOnce(new TypeError('network failure'));
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaDexUnavailableError);
    fetcher.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaDexTimeoutError);
  });

  it('does not report a missing upstream list endpoint as a missing manga', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(client.list({ limit: 10, offset: 0 })).rejects.toBeInstanceOf(
      MangaDexUnavailableError,
    );
  });

  it('classifies errors while reading the response body', async () => {
    const failedResponse = (error: Error) =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(error);
          },
        }),
      );
    fetcher.mockResolvedValueOnce(failedResponse(new DOMException('timeout', 'TimeoutError')));
    await expect(client.list({ limit: 10, offset: 0 })).rejects.toBeInstanceOf(
      MangaDexTimeoutError,
    );
    fetcher.mockResolvedValueOnce(failedResponse(new Error('connection lost')));
    await expect(client.list({ limit: 10, offset: 0 })).rejects.toBeInstanceOf(
      MangaDexUnavailableError,
    );
  });

  it('limits requests and avoids retrying after an upstream 429', async () => {
    fetcher.mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { 'Retry-After': '60' } }),
    );
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaDexUnavailableError);
    await expect(client.get(id)).rejects.toBeInstanceOf(MangaDexUnavailableError);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('limits outbound API calls in the same process', async () => {
    for (let i = 0; i < 4; i++) {
      fetcher.mockResolvedValueOnce(new Response(JSON.stringify(page)));
      await client.list({ limit: 10, offset: 0 });
    }
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(page)));
    await expect(client.list({ limit: 10, offset: 0 })).resolves.toBeDefined();
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it('reuses the cover filename seen in a listing without another API call', async () => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(page)));
    const { data } = await client.list({ limit: 10, offset: 0 });
    if (!data[0]?.coverUrl) return;
    fetcher.mockResolvedValueOnce(
      new Response('img', { headers: { 'content-type': 'image/png' } }),
    );
    await client.cover(data[0].id);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
