import Link from "next/link";
import type { ReactNode } from "react";

/** Centered card used by the admin sign-in, forgot-password and reset-password pages. */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex flex-1 items-center justify-center bg-bg-soft px-5 py-16">
      <div className="rise w-full max-w-[380px]">
        <div className="mb-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-[14px] bg-ink text-white">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
              <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
            </svg>
          </span>
          <h1 className="display mt-5 text-[28px]">{title}</h1>
          <p className="mt-1 text-[14px] text-muted">{subtitle}</p>
        </div>
        <div className="space-y-3 rounded-3xl bg-white p-6 ring-1 ring-black/[0.05]">{children}</div>
        <p className="mt-6 text-center text-[13px] text-muted">
          {footer ?? (
            <Link href="/" className="hover:text-ink">
              ← Back to the store
            </Link>
          )}
        </p>
      </div>
    </main>
  );
}
