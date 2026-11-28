import { InvalidMangaQueryError, MangaNotFoundError } from '../errors/manga.errors.js';
import { mangaDexClient } from '../integrations/mangadex.client.js';
import { hasCoverSnapshot } from '../repositories/order.repository.js';
import type { MangaListOptions } from '../types/manga.js';

const statuses = ['ongoing', 'completed', 'hiatus', 'cancelled'] as const;

function numberParam(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) throw new InvalidMangaQueryError();
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max)
    throw new InvalidMangaQueryError();
  return number;
}

export function listMangas(query: URLSearchParams) {
  const allowed = ['title', 'status', 'limit', 'offset'];
  for (const key of query.keys()) {
    if (!allowed.includes(key) || query.getAll(key).length !== 1)
      throw new InvalidMangaQueryError();
  }
  const options: MangaListOptions = {
    limit: numberParam(query.get('limit'), 10, 1, 100),
    offset: numberParam(query.get('offset'), 0, 0, 10000),
  };
  if (options.offset + options.limit > 10000) throw new InvalidMangaQueryError();
  const title = query.get('title');
  if (title !== null) {
    if (!title.trim() || Array.from(title.trim()).length > 100) throw new InvalidMangaQueryError();
    options.title = title.trim();
  }
  const status = query.get('status');
  if (status !== null) {
    const found = statuses.find((item) => item === status);
    if (!found) throw new InvalidMangaQueryError();
    options.status = found;
  }
  return mangaDexClient.list(options);
}

export function getManga(id: string) {
  return mangaDexClient.get(id);
}

export function getMangaCover(id: string) {
  return mangaDexClient.cover(id);
}

export async function getMangaCoverVersion(id: string, fileName: string) {
  const coverUrl = `/api/mangas/${id}/covers/${fileName}`;
  if (!(await hasCoverSnapshot(id, coverUrl))) throw new MangaNotFoundError();
  return mangaDexClient.coverVersion(id, fileName);
}
