import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Cover, EmptyState, ErrorState, HomeLink, Price, Quantity } from "@/components/shared";
import { ApiError, publicRequest } from "@/lib/api";
import type { Manga } from "@/lib/types";
import { useCart } from "@/features/cart/cart";
import { statusLabel } from "./status";

export function MangaPageView() {
  const { id } = useParams();
  const [quantity, setQuantity] = useState(1);
  const { add } = useCart();
  const query = useQuery({
    queryKey: ["manga", id],
    queryFn: () => publicRequest<{ manga: Manga }>(`/api/mangas/${encodeURIComponent(id ?? "")}`),
    enabled: Boolean(id),
  });
  if (query.isPending) return <Skeleton className="h-96 bg-card" />;
  if (query.isError)
    return (
      <>
        <HomeLink />
        <div className="mt-6">
          {query.error instanceof ApiError && query.error.status === 404 ? (
            <EmptyState title="Mangá não encontrado" />
          ) : (
            <ErrorState
              error={query.error}
              retry={() => {
                void query.refetch();
              }}
            />
          )}
        </div>
      </>
    );
  const manga = query.data.manga;
  return (
    <div className="space-y-6">
      <HomeLink />
      <div className="grid gap-8 md:grid-cols-[minmax(200px,320px)_1fr]">
        <Cover path={manga.coverUrl} title={manga.title} className="aspect-[3/4] rounded-xl" />
        <div className="space-y-5">
          <p className="text-sm uppercase tracking-widest text-primary">
            {statusLabel(manga.status)}
          </p>
          <h1 className="text-3xl font-bold sm:text-4xl">{manga.title}</h1>
          <Price cents={manga.priceInCents} className="block text-2xl" />
          <div className="flex flex-wrap gap-3">
            <Quantity value={quantity} onChange={setQuantity} />
            <Button
              onClick={() => {
                add(manga, quantity);
                toast.success("Adicionado ao carrinho");
              }}
            >
              Adicionar ao carrinho
            </Button>
          </div>
          <p className="whitespace-pre-line leading-relaxed text-zinc-300">
            {manga.description || "Sinopse indisponível."}
          </p>
          <p>
            <span className="text-muted">Autoria: </span>
            {manga.authors.join(", ") || "Não informada"}
          </p>
          {manga.artists.length > 0 && (
            <p>
              <span className="text-muted">Arte: </span>
              {manga.artists.join(", ")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {manga.tags.map((tag) => (
              <span className="rounded-full border border-border px-3 py-1 text-xs" key={tag}>
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
