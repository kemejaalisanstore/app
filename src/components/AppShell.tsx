"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SessionUser } from "@/lib/auth";

const STORE_LOGO_URL = "https://i.imgur.com/gqhMFu0.png";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  adminOnly?: boolean;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Beranda",
    description: "Ringkasan operasional harian",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 shrink-0"
      >
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/invoices",
    label: "Management Invoice",
    shortLabel: "Invoice",
    description: "Faktur penjualan dan status pembayaran",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 shrink-0"
      >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="M8 13h8" />
        <path d="M8 17h5" />
      </svg>
    ),
  },
  {
    href: "/stock",
    label: "Management Stok",
    shortLabel: "Stok",
    description: "Inventaris ukuran dan SKU kemeja",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 shrink-0"
      >
        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
        <path d="m3.3 7 8.7 5 8.7-5" />
        <path d="M12 22V12" />
      </svg>
    ),
  },
  {
    href: "/supplier-debts",
    label: "Hutang Supplier",
    shortLabel: "Hutang",
    description: "Catatan tagihan dan jatuh tempo supplier",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 shrink-0"
      >
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
      </svg>
    ),
  },
  {
    href: "/cashflow",
    label: "Cashflow",
    shortLabel: "Cashflow",
    description: "Arus kas masuk dan keluar",
    adminOnly: true,
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 shrink-0"
      >
        <path d="M12 2v20" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
  {
    href: "/settings",
    label: "Pengaturan",
    shortLabel: "Setelan",
    description: "Profil toko, pengguna, dan format invoice",
    adminOnly: true,
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 shrink-0"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.41 1.1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
      </svg>
    ),
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatRoleLabel(role: string): string {
  if (role === "admin") return "Administrator";
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}

interface AppShellProps {
  user: SessionUser;
  storeName: string;
  children: React.ReactNode;
}

export function AppShell({ user, storeName, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || user.role === "admin"
  );

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileOpen(false);
        menuBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  const activeNav =
    visibleNav.find((item) => isActive(item.href)) ?? visibleNav[0];
  const userInitials = getInitials(user.name);
  const roleLabel = formatRoleLabel(user.role);

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[#F6F7F9] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-[#2A2B2D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      {/* Desktop Sidebar */}
      <aside
        aria-label="Sidebar navigasi"
        className={`hidden lg:flex flex-col shrink-0 self-start sticky top-0 h-dvh bg-white border-r border-slate-200/80 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {/* Brand Header */}
        <div
          className={`h-16 border-b border-slate-200/80 flex items-center shrink-0 ${
            collapsed ? "justify-center px-2" : "justify-between gap-2 px-4"
          }`}
        >
          {!collapsed && (
            <Link
              href="/"
              className="flex items-center min-w-0 rounded-lg py-1 transition-opacity duration-300 hover:opacity-85"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={STORE_LOGO_URL}
                alt={storeName}
                width={168}
                height={36}
                className="h-9 w-auto max-w-[172px] object-contain object-left"
              />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            title={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={`h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                collapsed ? "rotate-180" : ""
              }`}
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Navigasi utama"
          className="flex-1 overflow-y-auto py-4 px-3 space-y-1"
        >
          {visibleNav.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 min-h-[44px] rounded-lg text-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                  collapsed ? "justify-center px-0" : "px-3"
                } ${
                  active
                    ? "bg-[#2A2B2D] text-white font-semibold"
                    : "text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 font-medium"
                }`}
              >
                {item.icon}
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-200/80 shrink-0">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${user.name} (${roleLabel})`}
                className="h-9 w-9 rounded-lg bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-semibold flex items-center justify-center"
              >
                {userInitials}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Keluar dari akun"
                aria-label="Keluar dari akun"
                className="h-10 w-10 rounded-lg flex items-center justify-center text-rose-700 hover:bg-rose-50 active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="h-5 w-5"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-2 space-y-2">
              <div className="flex items-center gap-3 px-1.5 pt-1">
                <span
                  aria-hidden="true"
                  className="h-9 w-9 rounded-lg bg-white border border-slate-200/90 text-[#2A2B2D] text-xs font-semibold flex items-center justify-center shrink-0"
                >
                  {userInitials}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {user.name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{roleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 rounded-lg bg-white border border-slate-200/90 text-sm font-medium text-rose-700 hover:bg-rose-50 hover:border-rose-200 active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-60"
                aria-label="Keluar dari akun"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Right Column: Desktop Header + Mobile Header + Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Contextual Header */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-8 items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-900 tracking-tight truncate">
              {activeNav?.label}
            </span>
            {activeNav?.description && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  /
                </span>
                <span className="text-sm text-slate-500 truncate">
                  {activeNav.description}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200/80 px-2.5 py-1 text-xs font-medium text-slate-700">
              {roleLabel}
            </span>
          </div>
        </header>

        {/* Mobile & Tablet Top Header */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 flex items-center justify-between gap-3">
          <button
            ref={menuBtnRef}
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-drawer"
            aria-label="Buka menu navigasi"
            className="min-h-[44px] px-2.5 -ml-2 rounded-lg flex items-center gap-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-5 w-5"
            >
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
            <span>Menu</span>
          </button>

          <span className="text-sm font-semibold text-slate-900 tracking-tight truncate">
            {activeNav?.label || storeName}
          </span>

          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 shrink-0">
            {user.role === "admin" ? "Admin" : roleLabel}
          </span>
        </header>

        {/* Mobile Slide-Over Drawer */}
        {mobileOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            id="mobile-drawer"
          >
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-white h-dvh flex flex-col border-r border-slate-200 shadow-2xl z-10">
              <div className="h-14 px-4 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={STORE_LOGO_URL}
                    alt={storeName}
                    width={160}
                    height={32}
                    className="h-8 w-auto max-w-[168px] object-contain object-left"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu"
                  className="h-11 w-11 -mr-1.5 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-5 w-5"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>
              </div>

              <nav
                aria-label="Navigasi mobile"
                className="flex-1 p-3 space-y-1 overflow-y-auto"
              >
                {visibleNav.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 min-h-[44px] px-3 rounded-lg text-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                        active
                          ? "bg-[#2A2B2D] text-white font-semibold"
                          : "text-slate-700 hover:bg-slate-100 font-medium"
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="p-3 border-t border-slate-200/80 shrink-0">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-2 space-y-2">
                  <div className="flex items-center gap-3 px-1.5 pt-1">
                    <span
                      aria-hidden="true"
                      className="h-9 w-9 rounded-lg bg-white border border-slate-200/90 text-[#2A2B2D] text-xs font-semibold flex items-center justify-center shrink-0"
                    >
                      {userInitials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {user.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {roleLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="w-full min-h-[44px] rounded-lg bg-white border border-slate-200/90 text-rose-700 font-semibold text-sm hover:bg-rose-50 hover:border-rose-200 active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-60"
                  >
                    {loggingOut ? "Keluar..." : "Keluar"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area (padded at bottom on mobile for bottom nav) */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 pb-24 lg:pb-10 focus:outline-none"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Navigasi bawah mobile"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 flex justify-around items-stretch pb-[env(safe-area-inset-bottom)]"
        >
          {visibleNav.slice(0, 5).map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex-1 min-h-[58px] flex flex-col items-center justify-center gap-1 text-xs px-1 py-1.5 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  active
                    ? "text-[#2A2B2D] font-semibold"
                    : "text-slate-500 font-medium hover:text-slate-800"
                }`}
              >
                <span
                  className={`flex items-center justify-center rounded-lg px-3 py-1 transition-colors duration-300 ${
                    active ? "bg-[#2A2B2D]/10" : "bg-transparent"
                  }`}
                >
                  {item.icon}
                </span>
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
