"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard } from "@/components/admin/auth-card";
import { Button, Input, Notice } from "@/components/admin/ui";
import { adminApi } from "@/lib/admin-api";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  // ?reset=1 is set by the reset-password page after a successful reset.
  const justReset = useSearchParams().get("reset") === "1";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await adminApi.login(email, password);
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Store admin" subtitle="Sign in to manage your inventory.">
      <form onSubmit={onSubmit} className="space-y-3">
        {justReset && !error && <Notice tone="success">Your password was updated. Sign in with the new one.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <Input
          type="email"
          autoComplete="username"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
          className="h-11"
        />
        <Input
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="h-11"
        />
        <Button type="submit" loading={loading} className="h-11 w-full">
          Sign in
        </Button>
        <p className="pt-1 text-center text-[13px]">
          <Link
            href={email ? `/admin/forgot-password?email=${encodeURIComponent(email)}` : "/admin/forgot-password"}
            className="text-accent hover:underline"
          >
            Forgot password?
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
