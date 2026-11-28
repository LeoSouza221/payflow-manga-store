import type { ServerResponse } from 'node:http';
import {
  InvalidMangaQueryError,
  MangaDexResponseError,
  MangaDexTimeoutError,
  MangaDexUnavailableError,
  MangaNotFoundError,
} from '../errors/manga.errors.js';
import { sendJson } from '../http/json.js';
import {
  getManga,
  getMangaCover,
  getMangaCoverVersion,
  listMangas,
} from '../services/manga.service.js';
import type { MangaCover } from '../types/manga.js';

function handleError(res: ServerResponse, error: unknown): void {
  if (error instanceof InvalidMangaQueryError)
    return sendJson(res, 400, { error: 'Invalid query' });
  if (error instanceof MangaNotFoundError) return sendJson(res, 404, { error: 'Manga not found' });
  if (error instanceof MangaDexTimeoutError)
    return sendJson(res, 504, { error: 'MangaDex timeout' });
  if (error instanceof MangaDexUnavailableError)
    return sendJson(res, 503, { error: 'MangaDex unavailable' });
  if (error instanceof MangaDexResponseError)
    return sendJson(res, 502, { error: 'Invalid MangaDex response' });
  throw error;
}

export async function listMangasController(
  res: ServerResponse,
  query: URLSearchParams,
): Promise<void> {
  try {
    sendJson(res, 200, await listMangas(query));
  } catch (error) {
    handleError(res, error);
  }
}

export async function getMangaController(res: ServerResponse, id: string): Promise<void> {
  try {
    sendJson(res, 200, { manga: await getManga(id) });
  } catch (error) {
    handleError(res, error);
  }
}

async function sendCover(
  res: ServerResponse,
  fetchCover: () => Promise<MangaCover>,
): Promise<void> {
  try {
    const cover = await fetchCover();
    res.writeHead(200, {
      'Content-Type': cover.contentType,
      'Content-Length': cover.body.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=3600',
    });
    res.end(cover.body);
  } catch (error) {
    handleError(res, error);
  }
}

export function getMangaCoverController(res: ServerResponse, id: string): Promise<void> {
  return sendCover(res, () => getMangaCover(id));
}

export function getMangaCoverVersionController(
  res: ServerResponse,
  id: string,
  fileName: string,
): Promise<void> {
  return sendCover(res, () => getMangaCoverVersion(id, fileName));
}
