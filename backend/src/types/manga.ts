export interface Manga {
  id: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  authors: string[];
  artists: string[];
  tags: string[];
  status: string;
  priceInCents: number;
}

export interface MangaListOptions {
  limit: number;
  offset: number;
  title?: string;
  status?: 'ongoing' | 'completed' | 'hiatus' | 'cancelled';
}

export interface MangaPage {
  data: Manga[];
  limit: number;
  offset: number;
  total: number;
}

export interface MangaCover {
  contentType: string;
  body: Buffer;
}
