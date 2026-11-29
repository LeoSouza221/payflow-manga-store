import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/shared";
import { publicRequest } from "@/lib/api";
import type { MangaPage } from "@/lib/types";
import { Filters } from "./filters";
import { MangaCard } from "./manga-card";
import { statuses } from "./status";
const limit = 12;

export function parseFilters(params: URLSearchParams) {
  const rawTitle = params.get("title")?.trim() ?? "";
  const title = Array.from(rawTitle).length <= 100 ? rawTitle : "";
  const rawStatus = params.get("status") ?? "";
  const status = statuses.some(([value]) => value === rawStatus) ? rawStatus : "";
  const rawOffset = params.get("offset") ?? "0";
  const number = /^\d+$/.test(rawOffset) ? Number(rawOffset) : 0;
  const offset =
    Number.isSafeInteger(number) && number >= 0 && number + limit <= 10000 ? number : 0;
  return { title, status, offset };
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const { title, status, offset } = parseFilters(params);
  const query = useQuery({
    queryKey: ["catalog", title, status, offset],
    queryFn: () => {
      const request = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      });
      if (title) request.set("title", title);
      if (status) request.set("status", status);
      return publicRequest<MangaPage>(`/api/mangas?${request}`);
    },
  });
  function update(next: { title: string; status: string; offset: number }) {
    const query = new URLSearchParams();
    if (next.title) query.set("title", next.title);
    if (next.status) query.set("status", next.status);
    if (next.offset) query.set("offset", String(next.offset));
    setParams(query);
  }
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <p className="text-sm font-bold uppercase tracking-[.2em] text-primary">
          Sua próxima história começa aqui
        </p>
        <h1 className="text-3xl font-bold sm:text-5xl">Encontre seu próximo mangá.</h1>
        <p className="max-w-2xl text-muted">
          Explore histórias para todos os gostos em uma loja demonstrativa feita para fãs de mangá.
        </p>
      </section>
      <Filters
        key={`${title}|${status}`}
        title={title}
        status={status}
        onSubmit={(t, s) => update({ title: t, status: s, offset: 0 })}
      />
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Catálogo</h2>
        {query.data && (
          <span className="text-sm text-muted">
            {query.data.total.toLocaleString("pt-BR")} resultados
          </span>
        )}
      </div>
      {query.isPending ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="aspect-[3/5] rounded-xl bg-card" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : query.data.data.length === 0 ? (
        <EmptyState title={title || status ? "Nenhum mangá encontrado" : "Catálogo vazio"}>
          Tente outros filtros ou volte mais tarde.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {query.data.data.map((manga) => (
            <MangaCard key={manga.id} manga={manga} />
          ))}
        </div>
      )}
      {query.data && query.data.total > limit && (
        <nav aria-label="Paginação" className="flex items-center justify-center gap-4">
          <Button
            variant="outline"
            disabled={offset === 0}
            onClick={() => update({ title, status, offset: Math.max(0, offset - limit) })}
          >
            Anterior
          </Button>
          <span className="text-sm text-muted">A partir de {offset + 1}</span>
          <Button
            variant="outline"
            disabled={offset + limit >= query.data.total || offset + 2 * limit > 10000}
            onClick={() => update({ title, status, offset: offset + limit })}
          >
            Próxima
          </Button>
        </nav>
      )}
    </div>
  );
}
