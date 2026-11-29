import { describe, expect, it } from "vitest";
import { parseFilters } from "./catalog";

describe("filtros do catálogo", () => {
  it("restaura filtros válidos da URL", () => {
    expect(parseFilters(new URLSearchParams("title=Naruto&status=ongoing&offset=12"))).toEqual({
      title: "Naruto",
      status: "ongoing",
      offset: 12,
    });
  });
  it("normaliza parâmetros inválidos antes de chamar a API", () => {
    expect(
      parseFilters(new URLSearchParams(`title=${"a".repeat(101)}&status=wrong&offset=9999`)),
    ).toEqual({ title: "", status: "", offset: 0 });
  });
});
