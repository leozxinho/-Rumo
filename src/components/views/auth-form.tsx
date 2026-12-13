"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import { fieldErrors } from "@/lib/validation";
import { Logo } from "@/components/app/logo";
import { Button, Field, Input } from "@/components/ui/primitives";

const signInSchema = z.object({
  email: z.email("Informe um e-mail válido"),
  password: z.string().min(1, "Informe sua senha"),
});
const signUpSchema = z.object({
  name: z.string().trim().min(1, "Informe seu nome").max(60),
  email: z.email("Informe um e-mail válido"),
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres").max(128),
});

/** Only same-origin relative paths are allowed as post-login redirects. */
function safeRedirect(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || raw.startsWith("/auth")) return "/";
  return raw;
}

function translateError(message?: string, code?: string) {
  const c = (code ?? "").toUpperCase();
  if (c.includes("INVALID_EMAIL_OR_PASSWORD") || /invalid (email|password)/i.test(message ?? "")) return "E-mail ou senha incorretos.";
  if (c.includes("USER_ALREADY_EXISTS")) return "Já existe uma conta com esse e-mail. Faça login.";
  if (c.includes("PASSWORD_TOO_SHORT")) return "A senha é muito curta.";
  if (c.includes("EMAIL_NOT_VERIFIED")) return "Confirme seu e-mail antes de entrar.";
  if (c.includes("TOO_MANY")) return "Muitas tentativas. Aguarde um pouco e tente novamente.";
  return message || "Não foi possível continuar. Tente novamente.";
}

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const params = useSearchParams();
  const redirectTo = safeRedirect(params.get("redirectTo"));
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const isSignUp = mode === "sign-up";

  const submit = async () => {
    setFormError("");
    const parsed = (isSignUp ? signUpSchema : signInSchema).safeParse(form);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setPending(true);
    try {
      const res = isSignUp
        ? await authClient.signUp.email({ name: form.name.trim(), email: form.email.trim(), password: form.password })
        : await authClient.signIn.email({ email: form.email.trim(), password: form.password });
      if (res.error) {
        setFormError(translateError(res.error.message, res.error.code));
        return;
      }
      // Full navigation so the server sees the new session cookie.
      window.location.assign(redirectTo);
    } catch {
      setFormError("Sem conexão com o servidor. Verifique sua internet.");
    } finally {
      setPending(false);
    }
  };

  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm animate-pop-in">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo className="size-10 rounded-xl" />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">{isSignUp ? "Crie sua conta" : "Bem-vindo de volta"}</h1>
          <p className="mt-1 text-sm text-fg-2">{isSignUp ? "Organize seu dia em poucos segundos." : "Entre para ver o que precisa ser feito hoje."}</p>
        </div>
        <form
          noValidate
          className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {isSignUp ? (
            <Field label="Nome" error={errors.name}>
              <Input autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} invalid={!!errors.name} autoFocus />
            </Field>
          ) : null}
          <Field label="E-mail" error={errors.email}>
            <Input type="email" inputMode="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} invalid={!!errors.email} autoFocus={!isSignUp} />
          </Field>
          <Field label="Senha" error={errors.password} hint={isSignUp ? "Mínimo de 8 caracteres." : undefined}>
            <Input type="password" autoComplete={isSignUp ? "new-password" : "current-password"} value={form.password} onChange={(e) => set("password", e.target.value)} invalid={!!errors.password} />
          </Field>
          {formError ? (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {formError}
            </p>
          ) : null}
          <Button type="submit" variant="primary" size="lg" loading={pending} className="justify-center">
            {isSignUp ? "Criar conta" : "Entrar"}
          </Button>
        </form>
        <p className="mt-5 text-center text-sm text-fg-2">
          {isSignUp ? "Já tem uma conta? " : "Ainda não tem conta? "}
          <Link href={`${isSignUp ? "/auth/sign-in" : "/auth/sign-up"}${redirectTo !== "/" ? `?redirectTo=${encodeURIComponent(redirectTo)}` : ""}`} className="font-medium text-primary hover:underline">
            {isSignUp ? "Entrar" : "Criar conta"}
          </Link>
        </p>
      </div>
    </div>
  );
}
