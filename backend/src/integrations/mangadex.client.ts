import { config } from '../config/config.js';
import {
  MangaDexResponseError,
  MangaDexTimeoutError,
  MangaDexUnavailableError,
  MangaNotFoundError,
} from '../errors/manga.errors.js';
import type { Manga, MangaCover, MangaListOptions, MangaPage } from '../types/manga.js';

const userAgent = 'PayFlowMangaStore/0.1 (personal educational project)';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const coverNamePattern = /^[a-z0-9][a-z0-9._-]{0,199}$/i;
const priceInCents = 2990;
const timeoutMs = 8000;
const maxRequestsPerSecond = 4;
const maxQueueWaitMs = 5000;
const maxCachedCovers = 2000;
const maxBytes = 5 * 1024 * 1024;
const uploadsOrigin = 'https://uploads.mangadex.org';

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new MangaDexResponseError('Invalid MangaDex response');
  }
  return value as Record<string, unknown>;
}

function localized(value: unknown): string | null {
  const translations = object(value);
  for (const language of ['pt-br', 'pt', 'en']) {
    const text = translations[language];
    if (typeof text === 'string' && text.trim()) return text;
  }
  for (const text of Object.values(translations)) {
    if (typeof text === 'string' && text.trim()) return text;
  }
  return null;
}

function mapManga(value: unknown): { manga: Manga; coverFile: string | null } {
  const raw = object(value);
  const attributes = object(raw.attributes);
  if (
    typeof raw.id !== 'string' ||
    !uuidPattern.test(raw.id) ||
    raw.type !== 'manga' ||
    typeof attributes.status !== 'string' ||
    attributes.contentRating !== 'safe' ||
    !Array.isArray(attributes.tags) ||
    !Array.isArray(raw.relationships)
  ) {
    throw new MangaDexResponseError('Invalid MangaDex manga');
  }
  const title = localized(attributes.title);
  if (!title) throw new MangaDexResponseError('MangaDex manga has no title');
  const authors: string[] = [];
  const artists: string[] = [];
  let coverFile: string | null = null;
  for (const entry of raw.relationships) {
    const relation = object(entry);
    if (!relation.attributes) continue;
    const details = object(relation.attributes);
    if (relation.type === 'author' && typeof details.name === 'string') authors.push(details.name);
    if (relation.type === 'artist' && typeof details.name === 'string') artists.push(details.name);
    if (relation.type === 'cover_art') {
      if (
        typeof details.fileName !== 'string' ||
        !coverNamePattern.test(details.fileName) ||
        details.fileName.includes('..')
      ) {
        throw new MangaDexResponseError('Invalid MangaDex cover filename');
      }
      coverFile = details.fileName;
    }
  }
  const tags = attributes.tags.map((entry: unknown) => {
    const tag = object(entry);
    const name = localized(object(tag.attributes).name);
    if (!name) throw new MangaDexResponseError('Invalid MangaDex tag');
    return name;
  });
  return {
    manga: {
      id: raw.id,
      title,
      description: localized(attributes.description),
      coverUrl: coverFile ? `/api/mangas/${raw.id}/cover` : null,
      authors,
      artists,
      tags,
      status: attributes.status,
      priceInCents,
    },
    coverFile,
  };
}

export class MangaDexClient {
  private readonly recentRequests: number[] = [];
  private blockedUntil = 0;
  private readonly coverFiles = new Map<string, string>();

  constructor(
    private readonly baseUrl: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  private async acquireSlot(): Promise<void> {
    const deadline = Date.now() + maxQueueWaitMs;
    while (true) {
      const now = Date.now();
      if (now < this.blockedUntil) {
        throw new MangaDexUnavailableError('MangaDex request limit reached');
      }
      while (this.recentRequests.length && this.recentRequests[0]! <= now - 1000) {
        this.recentRequests.shift();
      }
      if (this.recentRequests.length < maxRequestsPerSecond) {
        this.recentRequests.push(now);
        return;
      }
      const wait = this.recentRequests[0]! + 1000 - now;
      if (now + wait > deadline) {
        throw new MangaDexUnavailableError('MangaDex request limit reached');
      }
      await new Promise((resolve) => setTimeout(resolve, wait + 5));
    }
  }

  private rememberCover(id: string, coverFile: string | null): void {
    if (!coverFile) return;
    const key = id.toLowerCase();
    this.coverFiles.delete(key);
    this.coverFiles.set(key, coverFile);
    if (this.coverFiles.size > maxCachedCovers) {
      this.coverFiles.delete(this.coverFiles.keys().next().value!);
    }
  }

  private async request(url: URL, apiRequest: boolean): Promise<Response> {
    if (apiRequest) await this.acquireSlot();
    try {
      const response = await this.fetcher(url, {
        headers: { 'User-Agent': userAgent, Accept: apiRequest ? 'application/json' : 'image/*' },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error',
      });
      if (response.status === 404 && (!apiRequest || url.pathname !== '/manga')) {
        throw new MangaNotFoundError('Manga not found');
      }
      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : 60;
        this.blockedUntil = Date.now() + Math.min(Math.max(seconds, 1), 3600) * 1000;
        throw new MangaDexUnavailableError('MangaDex rate limited requests');
      }
      if (!response.ok) throw new MangaDexUnavailableError('MangaDex request failed');
      return response;
    } catch (error) {
      if (
        error instanceof MangaNotFoundError ||
        error instanceof MangaDexUnavailableError ||
        error instanceof MangaDexResponseError
      ) {
        throw error;
      }
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new MangaDexTimeoutError('MangaDex request timed out', { cause: error });
      }
      throw new MangaDexUnavailableError('MangaDex is unavailable', { cause: error });
    }
  }

  private async readBody(response: Response): Promise<Buffer> {
    const reader = response.body?.getReader();
    if (!reader) throw new MangaDexResponseError('MangaDex response has no body');
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > maxBytes) {
          await reader.cancel();
          throw new MangaDexResponseError('MangaDex response exceeds size limit');
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof MangaDexResponseError) throw error;
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new MangaDexTimeoutError('MangaDex response timed out', { cause: error });
      }
      throw new MangaDexUnavailableError('MangaDex response could not be read', { cause: error });
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }

  private async json(url: URL): Promise<Record<string, unknown>> {
    const response = await this.request(url, true);
    const body = await this.readBody(response);
    let result: unknown;
    try {
      result = JSON.parse(body.toString('utf8'));
    } catch (error) {
      throw new MangaDexResponseError('Invalid MangaDex JSON', { cause: error });
    }
    const parsed = object(result);
    if (parsed.result !== 'ok') throw new MangaDexResponseError('Invalid MangaDex result');
    return parsed;
  }

  private mangaUrl(path: string): URL {
    const url = new URL(path, this.baseUrl);
    for (const include of ['cover_art', 'author', 'artist']) {
      url.searchParams.append('includes[]', include);
    }
    return url;
  }

  async list(options: MangaListOptions): Promise<MangaPage> {
    const url = this.mangaUrl('/manga');
    url.searchParams.set('limit', String(options.limit));
    url.searchParams.set('offset', String(options.offset));
    url.searchParams.append('contentRating[]', 'safe');
    if (options.title) url.searchParams.set('title', options.title);
    if (options.status) url.searchParams.append('status[]', options.status);
    const response = await this.json(url);
    if (
      !Array.isArray(response.data) ||
      typeof response.limit !== 'number' ||
      !Number.isInteger(response.limit) ||
      response.limit < 1 ||
      typeof response.offset !== 'number' ||
      !Number.isInteger(response.offset) ||
      response.offset < 0 ||
      typeof response.total !== 'number' ||
      !Number.isInteger(response.total) ||
      response.total < 0
    ) {
      throw new MangaDexResponseError('Invalid MangaDex pagination');
    }
    return {
      data: response.data.map((item: unknown) => {
        const { manga, coverFile } = mapManga(item);
        this.rememberCover(manga.id, coverFile);
        return manga;
      }),
      limit: response.limit,
      offset: response.offset,
      total: response.total,
    };
  }

  private async details(id: string): Promise<{ manga: Manga; coverFile: string | null }> {
    const response = await this.json(this.mangaUrl(`/manga/${id}`));
    const raw = object(response.data);
    const rating = object(raw.attributes).contentRating;
    if (typeof rating !== 'string') throw new MangaDexResponseError('Invalid MangaDex rating');
    if (rating !== 'safe') throw new MangaNotFoundError();
    const result = mapManga(raw);
    if (result.manga.id.toLowerCase() !== id.toLowerCase()) {
      throw new MangaDexResponseError('MangaDex returned an unexpected ID');
    }
    this.rememberCover(result.manga.id, result.coverFile);
    return result;
  }

  async get(id: string): Promise<Manga> {
    return (await this.details(id)).manga;
  }

  async getMany(ids: string[]): Promise<Manga[]> {
    const mangas: Manga[] = [];
    for (let start = 0; start < ids.length; start += 100) {
      const batch = ids.slice(start, start + 100);
      const requested = new Set(batch.map((id) => id.toLowerCase()));
      const url = this.mangaUrl('/manga');
      url.searchParams.set('limit', String(batch.length));
      url.searchParams.set('offset', '0');
      url.searchParams.append('contentRating[]', 'safe');
      for (const id of batch) url.searchParams.append('ids[]', id);
      const response = await this.json(url);
      if (!Array.isArray(response.data)) throw new MangaDexResponseError('Invalid MangaDex list');
      const received = new Set<string>();
      for (const entry of response.data) {
        const { manga, coverFile } = mapManga(entry);
        if (coverFile) {
          manga.coverUrl = `/api/mangas/${manga.id}/covers/${encodeURIComponent(coverFile)}`;
        }
        const id = manga.id.toLowerCase();
        if (!requested.has(id) || received.has(id)) {
          throw new MangaDexResponseError('Unexpected MangaDex manga');
        }
        received.add(id);
        mangas.push(manga);
      }
      if (received.size !== requested.size) throw new MangaNotFoundError('Manga not found');
    }
    return mangas;
  }

  async cover(id: string): Promise<MangaCover> {
    const coverFile = this.coverFiles.get(id.toLowerCase()) ?? (await this.details(id)).coverFile;
    if (!coverFile) throw new MangaNotFoundError('Manga cover not found');
    return this.coverVersion(id, coverFile);
  }

  async coverVersion(id: string, coverFile: string): Promise<MangaCover> {
    if (!uuidPattern.test(id) || !coverNamePattern.test(coverFile) || coverFile.includes('..')) {
      throw new MangaNotFoundError('Manga cover not found');
    }
    const url = new URL(`/covers/${id}/${encodeURIComponent(coverFile)}`, uploadsOrigin);
    const response = await this.request(url, false);
    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (
      !contentType ||
      !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(contentType)
    ) {
      throw new MangaDexResponseError('Invalid MangaDex cover content type');
    }
    return { contentType, body: await this.readBody(response) };
  }
}

export const mangaDexClient = new MangaDexClient(config.mangaDexBaseUrl);
