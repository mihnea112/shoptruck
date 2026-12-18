"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import logo from "./logo.png";

const navItems = [
  { href: "/", label: "Acasă" },
  { href: "/catalog", label: "Catalog" },
  { href: "/promotii", label: "Promoții" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
];

let cachedAuth: { isLoggedIn: boolean; checkTime: number } | null = null;
const CACHE_DURATION = 60000; // 1 minute

export function MainHeader() {
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    setSearch(new URLSearchParams(window.location.search).get("q") || "");
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const term = search.trim();
    window.location.href = term
      ? `/catalog?q=${encodeURIComponent(term)}`
      : "/catalog";
  };

  useEffect(() => {
    const checkAuth = async () => {
      const now = Date.now();

      // Use cache if still valid
      if (
        cachedAuth &&
        now - cachedAuth.checkTime < CACHE_DURATION
      ) {
        setIsLoggedIn(cachedAuth.isLoggedIn);
        setIsLoading(false);
        return;
      }

      try {
        const res = await fetch("/api/auth/me", {
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        const isLogged = res.ok;
        setIsLoggedIn(isLogged);
        cachedAuth = { isLoggedIn: isLogged, checkTime: now };
      } catch {
        setIsLoggedIn(false);
        cachedAuth = { isLoggedIn: false, checkTime: now };
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
      });
      cachedAuth = null; // Clear cache
      router.push("/");
      router.refresh();
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  const action =
    "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100";
  const wrap = "w-full px-4 sm:px-6 lg:px-8";

  return (
    <header className="border-b border-slate-200 bg-white">
      {/* Top row: logo, search, account and cart */}
      <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3`}>
        <Link href="/" className="flex shrink-0 items-center">
          <Image src={logo} alt="ShopTruck logo" className="h-6 w-auto sm:h-10" />
        </Link>

        <form onSubmit={handleSearch} role="search" className="order-3 flex w-full min-w-0 overflow-hidden rounded-lg border-2 border-[#feab1f] focus-within:border-slate-900 md:order-none md:w-auto md:flex-1">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Caută în catalog"
            placeholder="Caută după nume, SKU, cod piesă, marcă..."
            className="h-11 w-full min-w-0 bg-white px-4 text-base text-slate-900 placeholder:text-slate-600 outline-none"
          />
          <button type="submit" aria-label="Caută" className="flex w-14 shrink-0 cursor-pointer items-center justify-center bg-[#feab1f] text-slate-950 transition-colors hover:bg-[#ffbd4d]">
            <Icon d="M21 21l-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z" />
          </button>
        </form>

        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Link href={!isLoading && isLoggedIn ? "/account" : "/login"} className={action}>
            <Icon d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />
            <span className="hidden sm:inline">{!isLoading && isLoggedIn ? "Contul meu" : "Autentifică-te"}</span>
            <span className="sr-only sm:hidden">{!isLoading && isLoggedIn ? "Contul meu" : "Autentifică-te"}</span>
          </Link>
          <Link href="/cos" className={action}>
            <Icon d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6M9 20h.01M17 20h.01" />
            <span className="hidden sm:inline">Coș</span>
            <span className="sr-only sm:hidden">Coș</span>
          </Link>
          {!isLoading && isLoggedIn && (
            <button type="button" onClick={handleLogout} className={action}>
              <Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              <span className="hidden lg:inline">Deconectare</span>
              <span className="sr-only lg:hidden">Deconectare</span>
            </button>
          )}
        </div>
      </div>

      {/* Second row: menu */}
      <div className="bg-[#feab1f]">
        <nav aria-label="Meniu principal" className={`${wrap} flex items-center justify-between gap-6 overflow-x-auto md:justify-center md:gap-16`}>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-slate-950 underline-offset-4 hover:underline"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
