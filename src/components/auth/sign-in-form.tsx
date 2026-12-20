"use client";

import * as React from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";

interface SignInFormProps {
  hasOwner: boolean;
}

export function SignInForm({ hasOwner }: SignInFormProps) {
  const [mode, setMode] = React.useState<"sign-in" | "sign-up">(
    hasOwner ? "sign-in" : "sign-up"
  );
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      if (mode === "sign-up") {
        const result = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.trim().split("@")[0] || "Pemilik",
        });

        if (result.error) {
          setError(result.error.message || "Gagal membuat akun pemilik.");
          setPending(false);
          return;
        }
      } else {
        const result = await authClient.signIn.email({
          email: email.trim(),
          password,
        });

        if (result.error) {
          setError(
            result.error.message || "Email atau kata sandi tidak valid. Silakan coba lagi."
          );
          setPending(false);
          return;
        }
      }

      // Full navigation ensures proxy.ts validates the newly minted session cookie
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setError("Permintaan autentikasi gagal. Silakan coba lagi.");
      setPending(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="space-y-6 rounded-xl border border-border bg-surface p-6 sm:p-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span aria-hidden="true" className="size-2 rounded-full bg-lavender" />
            <span className="font-mono uppercase tracking-wider">JAWIR</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {mode === "sign-in" ? "Masuk" : "Inisialisasi akun pemilik"}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {hasOwner
              ? "Sistem Kecerdasan Personal · Ruang kerja pemilik tunggal."
              : "Buat akun pemilik tunggal untuk menginisialisasi ruang kerja Neon kamu."}
          </p>
        </div>

        {!hasOwner && (
          <div
            className="flex gap-1.5"
            role="tablist"
            aria-label="Mode autentikasi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sign-up"}
              onClick={() => {
                setMode("sign-up");
                setShowPassword(false);
                setError(null);
              }}
              className={cn(
                "min-h-11 flex-1 rounded-lg border px-3 text-sm font-medium transition-colors",
                mode === "sign-up"
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              Buat Akun Pemilik
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sign-in"}
              onClick={() => {
                setMode("sign-in");
                setShowPassword(false);
                setError(null);
              }}
              className={cn(
                "min-h-11 flex-1 rounded-lg border px-3 text-sm font-medium transition-colors",
                mode === "sign-in"
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              Masuk
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "sign-up" && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-name"
                className="text-xs font-medium text-foreground"
              >
                Nama tampilan
              </label>
              <Input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex"
                autoComplete="name"
                className="min-h-11 bg-background"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="text-xs font-medium text-foreground"
            >
              Email
            </label>
            <Input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pemilik@contoh.id"
              autoComplete="email"
              className="min-h-11 bg-background"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="text-xs font-medium text-foreground"
            >
              Kata sandi
            </label>
            <div className="relative">
              <Input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                autoComplete={
                  mode === "sign-in" ? "current-password" : "new-password"
                }
                className="min-h-11 bg-background pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"
                }
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            disabled={pending || !email.trim() || password.length < 8}
            className="min-h-11 w-full gap-2"
          >
            <Lock className="size-4" />
            <span>
              {pending
                ? "Memverifikasi..."
                : mode === "sign-in"
                  ? "Masuk ke JAWIR"
                  : "Buat Akun Pemilik"}
            </span>
          </Button>
        </form>

        <p className="border-t border-border pt-4 font-mono text-[11px] text-muted-foreground">
          Dilindungi oleh Neon Auth · Akses pemilik tunggal
        </p>
      </div>
    </div>
  );
}
