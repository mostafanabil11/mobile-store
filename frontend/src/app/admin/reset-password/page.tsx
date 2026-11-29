"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthCard } from "@/components/admin/auth-card";
import { Button, Input, Notice } from "@/components/admin/ui";
import { adminApi } from "@/lib/admin-api";

type LinkState = { status: "checking" } | { status: "valid"; email: string } | { status: "invalid" };

const backToSignIn = (
  <Link href="/admin/login" className="hover:text-ink">
    ← Back to sign in
  </Link>
);

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Checking />}>
      <ResetPassword />
    </Suspense>
  );
}

function Checking() {
  return (
    <AuthCard title="Reset password" subtitle="Checking your link…" footer={backToSignIn}>
      <div className="skeleton h-32 rounded-2xl" />
    </AuthCard>
  );
}

function ResetPassword() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [link, setLink] = useState<LinkState>(token ? { status: "checking" } : { status: "invalid" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    adminApi
      .checkResetToken(token)
      .then((r) => setLink(r.valid ? { status: "valid", email: r.email } : { status: "invalid" }))
      .catch(() => setLink({ status: "invalid" }));
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      await adminApi.resetPassword(token, password);
      router.replace("/admin/login?reset=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset the password");
      setLoading(false);
    }
  }

  if (link.status === "checking") return <Checking />;

  if (link.status === "invalid") {
    return (
      <AuthCard
        title="Link expired"
        subtitle="This reset link is invalid, was already used, or has expired."
        footer={backToSignIn}
      >
        <Link
          href="/admin/forgot-password"
          className="flex h-11 w-full items-center justify-center rounded-full bg-ink text-[14px] font-medium text-white hover:bg-black"
        >
          Request a new link
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" subtitle={`For ${link.email}`} footer={backToSignIn}>
      <form onSubmit={onSubmit} className="space-y-3">
        {error && <Notice tone="error">{error}</Notice>}
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="New password (8+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoFocus
          className="h-11"
        />
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="Confirm new password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          className="h-11"
        />
        <Button type="submit" loading={loading} className="h-11 w-full">
          Update password
        </Button>
        <p className="text-center text-[12px] text-faint">Other devices will be signed out.</p>
      </form>
    </AuthCard>
  );
}
