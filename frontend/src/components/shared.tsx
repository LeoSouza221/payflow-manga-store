import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { coverSrc, errorMessage } from "@/lib/api";
import { money } from "@/lib/utils";

const coverQueue: (() => void)[] = [];
let coverTimer: ReturnType<typeof setTimeout> | undefined;

function scheduleCover(load: () => void) {
  coverQueue.push(load);
  function run() {
    coverQueue.shift()?.();
    coverTimer = coverQueue.length ? setTimeout(run, 400) : undefined;
  }
  if (!coverTimer) coverTimer = setTimeout(run, 400);
  return () => {
    const index = coverQueue.indexOf(load);
    if (index >= 0) coverQueue.splice(index, 1);
  };
}

export function Cover({
  path,
  title,
  className = "",
}: {
  path: string | null;
  title: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const [readySrc, setReadySrc] = useState<string>();
  const src = coverSrc(path);
  useEffect(() => {
    if (src) return scheduleCover(() => setReadySrc(src));
  }, [src]);
  return (
    <div className={`overflow-hidden bg-zinc-800 ${className}`}>
      {src && readySrc === src && failedSrc !== src ? (
        <img
          src={src}
          alt={`Capa de ${title}`}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-zinc-500"
          aria-label={`Capa indisponível: ${title}`}
        >
          <BookOpen size={36} />
        </div>
      )}
    </div>
  );
}

export function Quantity({
  value,
  onChange,
  label = "Quantidade",
  className = "",
}: {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center justify-between gap-2 rounded-lg border border-border ${className}`}
    >
      <button
        className="p-2"
        aria-label={`Diminuir ${label.toLowerCase()}`}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={16} />
      </button>
      <span className="min-w-6 text-center" aria-label={label}>
        {value}
      </span>
      <button
        className="p-2"
        aria-label={`Aumentar ${label.toLowerCase()}`}
        disabled={value >= Number.MAX_SAFE_INTEGER}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export function Price({
  cents,
  className = "",
}: {
  cents: number;
  className?: string;
}) {
  return (
    <span className={`font-semibold text-primary ${className}`}>
      {money(cents)}
    </span>
  );
}

export function ErrorState({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-xl border border-border bg-card p-6">
      <p>{errorMessage(error)}</p>
      {retry && (
        <Button variant="outline" className="mt-4" onClick={retry}>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-border p-10 text-center">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-3 text-muted">{children}</div>
    </div>
  );
}

export function HomeLink() {
  return (
    <Link to="/" className="text-sm text-primary hover:underline">
      ← Voltar ao catálogo
    </Link>
  );
}
