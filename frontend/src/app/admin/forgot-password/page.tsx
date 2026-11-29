"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard } from "@/components/admin/auth-card";
import { Button, Input, Notice } from "@/components/admin/ui";
import { adminApi } from "@/lib/admin-api";

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot password"
      subtitle="We'll email you a link to choose a new one."
      footer={
        <Link href="/admin/login" className="hover:text-ink">
          ← Back to sign in
        </Link>
      }
    >
      <Suspense>
        <ForgotForm />
      </Suspense>
    </AuthCard>
  );
}

function ForgotForm() {
  // Prefilled from the sign-in page when an email was already typed there.
  const [email, setEmail] = useState(useSearchParams().get("email") ?? "");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await adminApi.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <Notice tone="success">
          If <strong>{email}</strong> belongs to an admin account, a reset link is on its way. It expires in 30 minutes.
        </Notice>
        <p className="text-[13px] text-muted">Nothing arrived? Check your spam folder, or try again in a minute.</p>
        <Button type="button" variant="secondary" className="w-full" onClick={() => setSent(false)}>
          Send another link
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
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
      <Button type="submit" loading={loading} className="h-11 w-full">
        Send reset link
      </Button>
    </form>
  );
}
