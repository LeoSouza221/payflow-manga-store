import type { Tokens } from "./types";

export const apiUrl = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/$/, "");
const sessionKey = "payflow.session";
const sessionEvent = "payflow:session";
interface StoredSession extends Tokens {
  clientSessionId: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function readTokens(): StoredSession | null {
  const raw = localStorage.getItem(sessionKey);
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (
      typeof data === "object" &&
      data !== null &&
      "accessToken" in data &&
      typeof data.accessToken === "string" &&
      "refreshToken" in data &&
      typeof data.refreshToken === "string" &&
      "clientSessionId" in data &&
      typeof data.clientSessionId === "string"
    ) {
      return {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        clientSessionId: data.clientSessionId,
      };
    }
  } catch {
    // Invalid browser storage is treated as an expired session.
  }
  localStorage.removeItem(sessionKey);
  return null;
}

function saveTokens(tokens: StoredSession | null) {
  if (tokens) localStorage.setItem(sessionKey, JSON.stringify(tokens));
  else localStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event(sessionEvent));
}

export function onSessionChange(listener: () => void) {
  const storageListener = (event: StorageEvent) => {
    if (event.key === sessionKey || event.key === null) listener();
  };
  window.addEventListener("storage", storageListener);
  window.addEventListener(sessionEvent, listener);
  return () => {
    window.removeEventListener("storage", storageListener);
    window.removeEventListener(sessionEvent, listener);
  };
}

async function locked<T>(action: () => Promise<T>): Promise<T> {
  if (!navigator.locks) {
    throw new Error(
      "Este navegador não suporta a sincronização segura de sessão. Use um navegador atualizado.",
    );
  }
  return navigator.locks.request("payflow-auth", action);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers });
  if (!response.ok)
    throw new ApiError(
      response.status,
      "A solicitação não pôde ser concluída.",
    );
  return response.json() as Promise<T>;
}

export function publicRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  return request<T>(path, options);
}

async function refresh(failed: StoredSession): Promise<StoredSession> {
  return locked(async () => {
    const current = readTokens();
    if (!current) throw new ApiError(401, "Sessão encerrada.");
    if (current.clientSessionId !== failed.clientSessionId)
      throw new ApiError(401, "A sessão foi alterada.");
    if (current.accessToken !== failed.accessToken) return current;
    try {
      const next = await request<Tokens>("/api/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      const session = { ...next, clientSessionId: current.clientSessionId };
      saveTokens(session);
      return session;
    } catch (error) {
      // A lost refresh response may mean the token was already rotated.
      saveTokens(null);
      throw error;
    }
  });
}

export async function authenticatedRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const tokens = readTokens();
  if (!tokens) throw new ApiError(401, "Sessão encerrada.");
  try {
    return await request<T>(path, options, tokens.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    const next = await refresh(tokens);
    return request<T>(path, options, next.accessToken);
  }
}

export async function login(email: string, password: string) {
  return locked(async () => {
    const result = await request<Tokens & { user: import("./types").User }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      },
    );
    saveTokens({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      clientSessionId: crypto.randomUUID(),
    });
    return result.user;
  });
}

export async function logout() {
  const original = readTokens();
  return locked(async () => {
    const tokens = readTokens();
    if (!tokens || !original) return;
    if (tokens.clientSessionId !== original.clientSessionId)
      throw new ApiError(401, "A sessão foi alterada.");
    await request("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    saveTokens(null);
  });
}

export function coverSrc(path: string | null) {
  return path?.startsWith("/api/mangas/") ? `${apiUrl}${path}` : undefined;
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return "Sessão expirada ou credenciais inválidas.";
    if (error.status === 409)
      return "Esta operação entrou em conflito com o estado atual.";
    if (error.status === 429)
      return "Muitas tentativas. Aguarde e tente novamente.";
    if (error.status >= 500)
      return "Serviço indisponível. Tente novamente mais tarde.";
    return "Não foi possível concluir a solicitação. Confira os dados e tente novamente.";
  }
  return error instanceof Error &&
    error.message.includes("sincronização segura")
    ? error.message
    : "Não foi possível conectar ao serviço. Verifique sua conexão.";
}
