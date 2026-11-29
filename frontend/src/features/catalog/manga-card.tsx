import { useState } from "react";
import { Link } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Cover, Price, Quantity } from "@/components/shared";
import { useCart } from "@/features/cart/cart";
import type { Manga } from "@/lib/types";

export function MangaCard({ manga }: { manga: Manga }) {
  const [quantity, setQuantity] = useState(1);
  const { add } = useCart();
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <Link to={`/manga/${manga.id}`} aria-label={`Detalhes de ${manga.title}`}>
        <Cover path={manga.coverUrl} title={manga.title} className="aspect-[3/4]" />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Link
          to={`/manga/${manga.id}`}
          className="line-clamp-2 min-h-12 font-semibold hover:text-primary"
        >
          {manga.title}
        </Link>
        <Price cents={manga.priceInCents} />
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Quantity
            className="w-full sm:w-auto"
            value={quantity}
            onChange={setQuantity}
            label={`Quantidade de ${manga.title}`}
          />
          <Button
            className="flex-1"
            onClick={() => {
              add(manga, quantity);
              toast.success("Adicionado ao carrinho");
            }}
          >
            <ShoppingBag /> Adicionar
          </Button>
        </div>
      </div>
    </article>
  );
}
