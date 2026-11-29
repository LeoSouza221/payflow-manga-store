import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ApiError, errorMessage, publicRequest } from "@/lib/api";
import { useAuth } from "./auth";

function safeReturn(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")
    ? value
    : "/";
}

export function AuthPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "register" ? "register" : "login";
  const destination = safeReturn(params.get("returnTo"));
  const { user, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});

  if (!loading && user) return <Navigate to={destination} replace />;
  function changeTab(next: string) {
    const updated = new URLSearchParams(params);
    updated.set("tab", next);
    setParams(updated);
    setError("");
    setErrors({});
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const issues: typeof errors = {};
    if (tab === "register" && (!name.trim() || Array.from(name.trim()).length > 100))
      issues.name = "Informe um nome com até 100 caracteres.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) || email.trim().length > 254)
      issues.email = "Informe um e-mail válido.";
    if (password.length < 8 || password.length > 72)
      issues.password = "A senha deve ter entre 8 e 72 caracteres.";
    setErrors(issues);
    if (Object.keys(issues).length) return;
    setPending(true);
    setError("");
    let accountCreated = registered;
    try {
      if (tab === "register" && !registered) {
        await publicRequest("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ name, email, password }),
        });
        accountCreated = true;
        setRegistered(true);
      }
      await signIn(email, password);
      navigate(destination, { replace: true });
    } catch (caught) {
      if (tab === "register" && caught instanceof ApiError && caught.status === 409)
        setError("Este e-mail já está cadastrado.");
      else if (accountCreated)
        setError(`Cadastro concluído, mas não foi possível entrar. ${errorMessage(caught)}`);
      else setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="m-auto w-full max-w-md space-y-6">
      <Link to="/" className="text-sm text-primary hover:underline">
        ← Voltar ao catálogo
      </Link>
      <div>
        <h1 className="text-3xl font-bold">
          {tab === "login" ? "Bem-vindo de volta" : "Crie sua conta"}
        </h1>
        <p className="mt-2 text-muted">Suas próximas histórias estão esperando por você.</p>
      </div>
      <div
        className="grid grid-cols-2 border-b border-border"
        role="tablist"
        aria-label="Autenticação"
      >
        <button
          role="tab"
          aria-selected={tab === "login"}
          className={`p-3 ${tab === "login" ? "border-b-2 border-primary text-primary" : "text-muted"}`}
          onClick={() => changeTab("login")}
        >
          Entrar
        </button>
        <button
          role="tab"
          aria-selected={tab === "register"}
          className={`p-3 ${tab === "register" ? "border-b-2 border-primary text-primary" : "text-muted"}`}
          onClick={() => changeTab("register")}
        >
          Cadastro
        </button>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          void submit(event);
        }}
        noValidate
      >
        {tab === "register" && (
          <label className="flex flex-col gap-2 text-sm">
            Nome
            <input
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setRegistered(false);
              }}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name && (
              <span role="alert" className="text-red-300">
                {errors.name}
              </span>
            )}
          </label>
        )}
        <label className="flex flex-col gap-2 text-sm">
          E-mail
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setRegistered(false);
            }}
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email && (
            <span role="alert" className="text-red-300">
              {errors.email}
            </span>
          )}
        </label>
        <label className="flex flex-col gap-2 text-sm">
          Senha
          <input
            type="password"
            autoComplete={tab === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setRegistered(false);
            }}
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password && (
            <span role="alert" className="text-red-300">
              {errors.password}
            </span>
          )}
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending || loading}>
          {pending ? "Aguarde..." : tab === "login" ? "Entrar" : "Cadastrar e entrar"}
        </Button>
      </form>
    </div>
  );
}
