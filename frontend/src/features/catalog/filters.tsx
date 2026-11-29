import { useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { statuses } from "./status";

export function Filters({
  title,
  status,
  onSubmit,
}: {
  title: string;
  status: string;
  onSubmit: (title: string, status: string) => void;
}) {
  const [search, setSearch] = useState(title);
  const [selected, setSelected] = useState(status);
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit(search.trim(), selected);
      }}
    >
      <label className="flex flex-1 flex-col gap-2 text-sm">
        Buscar por título
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          placeholder="Qual será sua próxima leitura?"
        />
      </label>
      <label className="flex flex-col gap-2 text-sm">
        Status
        <span className="relative">
          <select
            className="w-full appearance-none pr-10"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">Todos os status</option>
            {statuses.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          />
        </span>
      </label>
      <Button type="submit" className="h-11">
        Buscar
      </Button>
    </form>
  );
}
