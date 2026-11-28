import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getMangaController,
  getMangaCoverController,
  getMangaCoverVersionController,
  listMangasController,
} from '../controllers/manga.controller.js';
import { sendJson } from '../http/json.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function mangaRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const parts = url.pathname.split('/');
  const isList = url.pathname === '/api/mangas';
  const isDetail = parts.length === 4 && parts[1] === 'api' && parts[2] === 'mangas';
  const isCover =
    parts.length === 5 && parts[1] === 'api' && parts[2] === 'mangas' && parts[4] === 'cover';
  const isCoverVersion =
    parts.length === 6 &&
    parts[1] === 'api' &&
    parts[2] === 'mangas' &&
    parts[4] === 'covers' &&
    !!parts[5];
  if (!isList && !isDetail && !isCover && !isCoverVersion)
    return sendJson(res, 404, { error: 'Not Found' });

  if (!isList && (!parts[3] || !uuid.test(parts[3])))
    return sendJson(res, 400, { error: 'Invalid manga ID' });

  if (req.method !== 'GET')
    return sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET' });

  if (isList) return listMangasController(res, url.searchParams);
  if (url.search) return sendJson(res, 400, { error: 'Invalid query' });
  const id = parts[3]!;
  if (isCover) return getMangaCoverController(res, id);
  if (isCoverVersion) return getMangaCoverVersionController(res, id, parts[5]!);
  return getMangaController(res, id);
}
