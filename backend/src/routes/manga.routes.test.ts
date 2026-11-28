import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as controllers from '../controllers/manga.controller.js';
import { mangaRoutes } from './manga.routes.js';

vi.mock('../controllers/manga.controller.js', () => ({
  listMangasController: vi.fn(),
  getMangaController: vi.fn(),
  getMangaCoverController: vi.fn(),
  getMangaCoverVersionController: vi.fn(),
}));

const id = 'f7d8ee5b-bb66-498f-9ea1-aa111dc0eaed';
const request = { method: 'GET' } as IncomingMessage;
const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
const url = (path: string) => new URL(path, 'http://localhost');

beforeEach(() => {
  vi.resetAllMocks();
  request.method = 'GET';
});

describe('public manga routes', () => {
  it('dispatches public list, detail and cover routes', async () => {
    const listUrl = url('/api/mangas?title=test');
    await mangaRoutes(request, response, listUrl);
    await mangaRoutes(request, response, url(`/api/mangas/${id}`));
    await mangaRoutes(request, response, url(`/api/mangas/${id}/cover`));
    await mangaRoutes(request, response, url(`/api/mangas/${id}/covers/cover.png`));
    expect(controllers.listMangasController).toHaveBeenCalledWith(response, listUrl.searchParams);
    expect(controllers.getMangaController).toHaveBeenCalledWith(response, id);
    expect(controllers.getMangaCoverController).toHaveBeenCalledWith(response, id);
    expect(controllers.getMangaCoverVersionController).toHaveBeenCalledWith(
      response,
      id,
      'cover.png',
    );
  });

  it('rejects invalid IDs, unknown paths and query strings on detail routes', async () => {
    await mangaRoutes(request, response, url('/api/mangas/invalid'));
    expect(response.writeHead).toHaveBeenLastCalledWith(400, expect.anything());
    await mangaRoutes(request, response, url(`/api/mangas/${id}/other`));
    expect(response.writeHead).toHaveBeenLastCalledWith(404, expect.anything());
    await mangaRoutes(request, response, url(`/api/mangas/${id}?x=1`));
    expect(response.writeHead).toHaveBeenLastCalledWith(400, expect.anything());
    expect(controllers.getMangaController).not.toHaveBeenCalled();
  });

  it('rejects unsupported methods without calling controllers', async () => {
    request.method = 'POST';
    await mangaRoutes(request, response, url('/api/mangas'));
    expect(response.writeHead).toHaveBeenCalledWith(405, expect.objectContaining({ Allow: 'GET' }));
    expect(controllers.listMangasController).not.toHaveBeenCalled();
  });
});
