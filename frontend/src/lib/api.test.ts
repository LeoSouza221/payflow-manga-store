// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticatedRequest } from "./api";

describe("rotação de sessão", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      "payflow.session",
      JSON.stringify({
        accessToken: "old",
        refreshToken: "refresh-old",
        clientSessionId: "session-one",
      }),
    );
    let tail: Promise<unknown> = Promise.resolve();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<unknown>) => {
          const next = tail.then(callback);
          tail = next.catch(() => undefined);
          return next;
        },
      },
    });
  });

  it("serializa refreshes concorrentes e usa o token já rotacionado", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/auth/refresh")) {
        return new Response(
          JSON.stringify({ accessToken: "new", refreshToken: "refresh-new" }),
          { status: 200 },
        );
      }
      const authorization = new Headers(init?.headers).get("Authorization");
      return authorization === "Bearer old"
        ? new Response("{}", { status: 401 })
        : new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await Promise.all([
      authenticatedRequest("/api/users/me"),
      authenticatedRequest("/api/orders"),
    ]);
    expect(result).toEqual([{ ok: true }, { ok: true }]);
    expect(
      fetchMock.mock.calls.filter(([url]) => url.endsWith("/api/auth/refresh")),
    ).toHaveLength(1);
    expect(
      JSON.parse(localStorage.getItem("payflow.session") ?? "{}").refreshToken,
    ).toBe("refresh-new");
    vi.unstubAllGlobals();
  });

  it("não reutiliza o refresh quando a resposta de rotação se perde", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/api/auth/refresh")) throw new TypeError("network");
        return new Response("{}", { status: 401 });
      }),
    );
    await expect(authenticatedRequest("/api/users/me")).rejects.toThrow(
      "network",
    );
    expect(localStorage.getItem("payflow.session")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("não repete a operação com outra conta quando a sessão muda", async () => {
    const fetchMock = vi.fn(async () => {
      localStorage.setItem(
        "payflow.session",
        JSON.stringify({
          accessToken: "other",
          refreshToken: "other-refresh",
          clientSessionId: "session-two",
        }),
      );
      return new Response("{}", { status: 401 });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      authenticatedRequest("/api/orders", { method: "POST" }),
    ).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
