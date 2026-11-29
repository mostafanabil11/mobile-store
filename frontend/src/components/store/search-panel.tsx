"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn, formatPrice, variantLine } from "@/lib/format";
import type { Paginated, Product } from "@/lib/types";
import { CloseIcon, SearchIcon } from "../ui/icons";

const useIsClient = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

const SUGGESTIONS = ["iPhone 17 Pro", "iPad", "AirPods", "MacBook", "Apple Watch"];

/**
 * Header search: opens a panel under the header with live results while typing.
 * Enter (or "See all results") goes to the shop filtered by the query.
 * Portalled to <body> because the header's backdrop-filter would trap a fixed panel inside it.
 */
export function SearchPanel() {
  const router = useRouter();
  const isClient = useIsClient();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const term = q.trim();

  // Live results, debounced; stale responses are ignored.
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/products?q=${encodeURIComponent(term)}&limit=5`, { signal: controller.signal })
        .then((r) => (r.ok ? (r.json() as Promise<Paginated<Product>>) : Promise.reject()))
        .then((data) => {
          setResults(data.items);
          setTotal(data.total);
        })
        .catch(() => {})
        .finally(() => !controller.signal.aborted && setLoading(false));
    }, 200);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [term]);

  // Focus the field, lock page scroll and close on Escape while open.
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function close() {
    setOpen(false);
    setQ("");
    setResults([]);
  }

  function submit(value = term) {
    if (!value) return;
    close();
    router.push(`/products?q=${encodeURIComponent(value)}`);
  }

  const panel = (
    <div
      className={cn("fixed inset-0 z-50 transition-opacity duration-200", open ? "opacity-100" : "pointer-events-none opacity-0")}
      inert={!open}
      aria-hidden={!open}
    >
      <button type="button" aria-label="Close search" tabIndex={-1} onClick={close} className="absolute inset-0 bg-black/20 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-label="Search products"
        className={cn(
          "relative border-b border-black/[0.06] bg-white shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-out",
          open ? "translate-y-0" : "-translate-y-4",
        )}
      >
        <div className="mx-auto max-w-[720px] px-5 pb-6 pt-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex items-center gap-3 border-b border-line-soft pb-3"
          >
            <SearchIcon size={20} className="shrink-0 text-muted" />
            <input
              ref={input}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search iPhone, iPad, AirPods…"
              enterKeyHint="search"
              className="h-11 flex-1 bg-transparent text-[20px] tracking-tight outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:hidden"
            />
            {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-muted border-r-transparent" />}
            <button
              type="button"
              onClick={close}
              aria-label="Close search"
              className="grid h-9 w-9 place-items-center rounded-full text-ink-2 transition-colors hover:bg-black/5"
            >
              <CloseIcon size={18} />
            </button>
          </form>

          {!term ? (
            <div className="pt-4">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-faint">Popular</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => submit(s)}
                    className="rounded-full bg-bg-soft px-3.5 py-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-black/[0.07]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-2">
              {results.length === 0 && !loading ? (
                <p className="py-6 text-center text-[14px] text-muted">No products match “{term}”.</p>
              ) : (
                <ul>
                  {results.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/products/${p.slug}`}
                        onClick={close}
                        className="-mx-2 flex items-center gap-4 rounded-2xl px-2 py-2 transition-colors hover:bg-bg-soft"
                      >
                        <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-bg-soft">
                          {p.images[0] && (
                            <Image src={p.images[0]} alt="" fill unoptimized sizes="48px" className="object-contain p-1 mix-blend-multiply" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{p.name}</span>
                          <span className="block truncate text-[13px] text-muted">{variantLine(p)}</span>
                        </span>
                        <span className="text-[14px] font-medium">{formatPrice(p.price)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {total > results.length && (
                <button
                  type="button"
                  onClick={() => submit()}
                  className="mt-3 text-[14px] font-medium text-accent hover:underline"
                >
                  See all {total} results
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search products"
        aria-expanded={open}
        className="grid h-9 w-9 place-items-center rounded-full text-ink-2 transition-colors hover:bg-black/5 hover:text-ink"
      >
        <SearchIcon />
      </button>
      {isClient && createPortal(panel, document.body)}
    </>
  );
}
