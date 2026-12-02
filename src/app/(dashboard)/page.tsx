import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  cashflowTransactions,
  invoices,
  products,
  productStocks,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatDateID, formatRupiah } from "@/lib/format";

const INVOICE_STATUS_STYLES: Record<string, string> = {
  Baru: "bg-slate-100 text-slate-800 border-slate-300/80",
  DP: "bg-amber-50 text-amber-900 border-amber-300/80",
  Lunas: "bg-emerald-50 text-emerald-900 border-emerald-300/80",
  Dikirim: "bg-sky-50 text-sky-900 border-sky-300/80",
  Batal: "bg-rose-50 text-rose-800 border-rose-300/80",
};

export default async function DashboardPage() {
  const user = await getSession();
  const isAdmin = user?.role === "admin";

  let invoiceList: (typeof invoices.$inferSelect)[] = [];
  let lowStockProducts: {
    id: number;
    name: string;
    sku: string;
    totalQty: number;
    minStock: number;
  }[] = [];
  let totalProducts = 0;
  let netCashflow = 0;
  let dbErrorMessage = "";

  try {
    const db = getDb();
    const [invRows, prodRows, stockRows] = await Promise.all([
      db.select().from(invoices).orderBy(desc(invoices.createdAt)).limit(50),
      db.select().from(products),
      db.select().from(productStocks),
    ]);

    invoiceList = invRows;
    totalProducts = prodRows.length;

    const qtyByProd = new Map<number, number>();
    for (const s of stockRows) {
      qtyByProd.set(s.productId, (qtyByProd.get(s.productId) || 0) + s.qty);
    }

    lowStockProducts = prodRows
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        totalQty: qtyByProd.get(p.id) || 0,
        minStock: p.minStock,
      }))
      .filter((p) => p.totalQty <= p.minStock);

    if (isAdmin) {
      const cfRows = await db.select().from(cashflowTransactions);
      for (const cf of cfRows) {
        netCashflow += cf.type === "income" ? cf.amount : -cf.amount;
      }
    }
  } catch (err) {
    dbErrorMessage =
      err instanceof Error ? err.message : "Koneksi ke server data terputus.";
  }

  const pendingInvoices = invoiceList.filter(
    (inv) => inv.status !== "Lunas" && inv.status !== "Batal"
  );
  const totalPiutang = pendingInvoices.reduce(
    (sum, inv) => sum + Math.max(0, inv.sisa),
    0
  );
  const recentInvoices = invoiceList.slice(0, 5);
  const topLowStock = lowStockProducts.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Ringkasan operasional
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Selamat datang, {user?.name}. Pantau piutang invoice, peringatan stok ukuran, dan arus kas toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/invoices"
            className="min-h-[44px] px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C48] active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-4 w-4"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8" />
              <path d="M8 17h5" />
            </svg>
            <span>Buka invoice</span>
          </Link>
          <Link
            href="/stock"
            className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-4 w-4 text-slate-600"
            >
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
            <span>Kelola stok</span>
          </Link>
        </div>
      </div>

      {dbErrorMessage ? (
        /* Error State dengan jalan keluar yang jelas (tidak menampilkan angka 0 palsu) */
        <section
          role="alert"
          aria-label="Kendala memuat data dashboard"
          className="rounded-2xl border border-amber-300 bg-amber-50/90 p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-5 w-5 text-amber-800 shrink-0 mt-0.5"
            >
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
            </svg>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-amber-950">
                Data ringkasan belum bisa dimuat
              </h2>
              <p className="text-sm text-amber-900 leading-relaxed max-w-2xl">
                Server tidak dapat mengambil data terbaru saat ini. Periksa koneksi internet atau konfigurasi database, lalu muat ulang halaman.
              </p>
              <p className="text-xs text-amber-800 font-mono break-all pt-1">
                Detail: {dbErrorMessage}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pl-8">
            <Link
              href="/"
              className="min-h-[44px] px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C48] active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              Muat ulang ringkasan
            </Link>
            <Link
              href="/invoices"
              className="min-h-[44px] px-4 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/60 active:scale-[0.98] text-amber-950 text-sm font-semibold inline-flex items-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              Buka halaman invoice
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* KPI Ringkas — Setiap kartu mengarah ke halaman detailnya */}
          <section aria-label="Ringkasan indikator utama">
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                isAdmin ? "xl:grid-cols-4" : "xl:grid-cols-3"
              } gap-4`}
            >
              {/* KPI 1: Piutang Belum Lunas (Leading financial figure) */}
              <Link
                href="/invoices"
                className="group bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-600">
                    Piutang belum lunas
                  </p>
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6" />
                      <path d="M8 13h8" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums break-words">
                    {formatRupiah(totalPiutang)}
                  </p>
                  <p className="text-xs text-slate-600 mt-1.5 tabular-nums flex items-center justify-between gap-2">
                    <span>
                      {pendingInvoices.length > 0
                        ? `${pendingInvoices.length} invoice menunggu pelunasan`
                        : "Semua invoice sudah lunas"}
                    </span>
                    <span className="font-semibold text-[#1E3A5F] group-hover:underline shrink-0">
                      Buka
                    </span>
                  </p>
                </div>
              </Link>

              {/* KPI 2: Peringatan Stok Menipis */}
              <Link
                href="/stock"
                className="group bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-600">
                    Stok menipis
                  </p>
                  <span
                    aria-hidden="true"
                    className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                      lowStockProducts.length > 0
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                    >
                      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                      <path d="M12 9v4" />
                      <path d="M12 17h.01" />
                    </svg>
                  </span>
                </div>
                <div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <p
                      className={`text-2xl font-semibold tracking-tight tabular-nums ${
                        lowStockProducts.length > 0
                          ? "text-amber-800"
                          : "text-slate-900"
                      }`}
                    >
                      {lowStockProducts.length} SKU
                    </p>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                        lowStockProducts.length > 0
                          ? "bg-amber-50 text-amber-900 border-amber-300/80"
                          : "bg-emerald-50 text-emerald-900 border-emerald-300/80"
                      }`}
                    >
                      {lowStockProducts.length > 0 ? "Perlu restock" : "Aman"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 flex items-center justify-between gap-2">
                    <span>
                      {lowStockProducts.length > 0
                        ? "Menyentuh batas minimum"
                        : "Tidak ada SKU kritis"}
                    </span>
                    <span className="font-semibold text-[#1E3A5F] group-hover:underline shrink-0">
                      Cek stok
                    </span>
                  </p>
                </div>
              </Link>

              {/* KPI 3: Total Produk Kemeja */}
              <Link
                href="/stock"
                className="group bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-600">
                    Total produk kemeja
                  </p>
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                    >
                      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                      <path d="m3.3 7 8.7 5 8.7-5" />
                      <path d="M12 22V12" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                    {totalProducts} SKU
                  </p>
                  <p className="text-xs text-slate-600 mt-1.5 flex items-center justify-between gap-2">
                    <span>Master katalog aktif</span>
                    <span className="font-semibold text-[#1E3A5F] group-hover:underline shrink-0">
                      Katalog
                    </span>
                  </p>
                </div>
              </Link>

              {/* KPI 4: Saldo Cashflow Bersih (Admin) */}
              {isAdmin && (
                <Link
                  href="/cashflow"
                  className="group bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-slate-600">
                      Saldo cashflow bersih
                    </p>
                    <span
                      aria-hidden="true"
                      className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4"
                      >
                        <path d="M12 2v20" />
                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                      </svg>
                    </span>
                  </div>
                  <div>
                    <p
                      className={`text-2xl font-semibold tracking-tight tabular-nums break-words ${
                        netCashflow < 0 ? "text-rose-800" : "text-slate-900"
                      }`}
                    >
                      {formatRupiah(netCashflow)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1.5 flex items-center justify-between gap-2">
                      <span>
                        {netCashflow < 0
                          ? "Arus kas defisit"
                          : "Akumulasi kas tercatat"}
                      </span>
                      <span className="font-semibold text-[#1E3A5F] group-hover:underline shrink-0">
                        Rincian kas
                      </span>
                    </p>
                  </div>
                </Link>
              )}
            </div>
          </section>

          {/* Dua Panel Kerja Utama */}
          <section
            aria-label="Aktivitas terbaru dan peringatan stok"
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {/* Panel Invoice Terbaru */}
            <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Invoice terbaru
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    {invoiceList.length > 0
                      ? `Menampilkan ${recentInvoices.length} dari ${invoiceList.length} invoice terakhir`
                      : "Belum ada transaksi tercatat"}
                  </p>
                </div>
                <Link
                  href="/invoices"
                  className="min-h-[44px] px-3 -mr-2 rounded-lg text-xs font-semibold text-[#1E3A5F] hover:bg-slate-100/80 inline-flex items-center transition-colors shrink-0"
                >
                  Semua invoice
                </Link>
              </div>

              {recentInvoices.length === 0 ? (
                <div className="px-5 py-12 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-slate-800">
                    Belum ada invoice tercatat
                  </p>
                  <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
                    Buat faktur penjualan pertama untuk mulai memantau tagihan pelanggan di sini.
                  </p>
                  <div className="pt-2">
                    <Link
                      href="/invoices"
                      className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C48] active:scale-[0.98] text-white text-xs font-semibold transition-all duration-300"
                    >
                      Buat invoice baru
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentInvoices.map((inv) => {
                    const badgeClass =
                      INVOICE_STATUS_STYLES[inv.status] ||
                      "bg-slate-100 text-slate-800 border-slate-300/80";
                    return (
                      <li
                        key={inv.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors duration-200"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              {inv.invoiceNo}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium ${badgeClass}`}
                            >
                              {inv.status}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {inv.customerName}
                          </p>
                          <p className="text-xs text-slate-600">
                            {formatDateID(inv.date)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-semibold tabular-nums text-slate-900">
                            {formatRupiah(inv.grandTotal)}
                          </p>
                          {inv.sisa > 0 && inv.status !== "Batal" && (
                            <p className="text-xs tabular-nums text-rose-800 font-medium mt-0.5">
                              Sisa {formatRupiah(inv.sisa)}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Panel Stok Menipis */}
            <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Peringatan stok menipis
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    {lowStockProducts.length > 0
                      ? `Menampilkan ${topLowStock.length} dari ${lowStockProducts.length} SKU di bawah batas minimum`
                      : "Semua produk di atas batas minimum"}
                  </p>
                </div>
                <Link
                  href="/stock"
                  className="min-h-[44px] px-3 -mr-2 rounded-lg text-xs font-semibold text-[#1E3A5F] hover:bg-slate-100/80 inline-flex items-center transition-colors shrink-0"
                >
                  Kelola stok
                </Link>
              </div>

              {topLowStock.length === 0 ? (
                <div className="px-5 py-12 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-slate-800">
                    Semua stok dalam batas aman
                  </p>
                  <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
                    Belum ada produk kemeja yang menyentuh batas minimum restock saat ini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {topLowStock.map((p) => (
                    <li
                      key={p.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors duration-200"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {p.name}
                        </p>
                        <p className="text-xs text-slate-600 flex items-center gap-1.5">
                          <span className="font-mono text-slate-700">
                            {p.sku || "Tanpa SKU"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Min: {p.minStock}
                          </span>
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-50 text-amber-900 border border-amber-300/80 tabular-nums">
                        Sisa {p.totalQty}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
