import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authenticatedRequest, login, logout, onSessionChange, readTokens } from "@/lib/api";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  error: unknown;
  retry: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const queryClient = useQueryClient();
  useEffect(() => onSessionChange(() => setRevision((value) => value + 1)), []);
  const hasSession = Boolean(readTokens());
  const profile = useQuery({
    queryKey: ["session", revision],
    queryFn: () => authenticatedRequest<{ user: User }>("/api/users/me"),
    enabled: hasSession,
    retry: false,
    staleTime: 60_000,
  });
  const signIn = useCallback(async (email: string, password: string) => {
    await login(email, password);
  }, []);
  const signOut = useCallback(async () => {
    await logout();
    queryClient.clear();
  }, [queryClient]);
  return (
    <AuthContext.Provider
      value={{
        user: hasSession ? (profile.data?.user ?? null) : null,
        loading: hasSession && profile.isPending,
        error: hasSession ? profile.error : null,
        retry: () => {
          void profile.refetch();
        },
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider ausente");
  return value;
}
