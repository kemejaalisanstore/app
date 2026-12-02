"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupplierDebtItem } from "@/db/schema";
import { parseOutgoingStockText } from "@/features/stock/import-parser";
import { ALISAN_SIZE_OPTIONS, isJumboSize } from "@/lib/alisan-sizes";
import {
  formatDateID,
  formatRupiah,
  formatRupiahInput,
  parseRupiahToInt,
  todayISO,
} from "@/lib/format";

interface SupplierDebtRecord {
  id: number;
  date: string;
  dueDate: string;
  supplierName: string;
  itemsJson: SupplierDebtItem[];
  totalAmount: number;
  paidAmount: number;
  remainingDebt: number;
  status: "Belum Lunas" | "Cicilan" | "Lunas";
  note: string;
  createdBy: string;
}

interface StockProductOption {
  id: number;
  sku: string;
  warehouseCode: string;
  name: string;
  purchasePrice: number;
  jumboPurchasePrice: number;
  sizes: { sizeLabel: string; qty: number }[];
}

function resolvePurchasePrice(
  prod: StockProductOption,
  sizeLabel: string
): number {
  if (isJumboSize(sizeLabel) && prod.jumboPurchasePrice > 0) {
    return prod.jumboPurchasePrice;
  }
  return prod.purchasePrice || 0;
}

const DEBT_STATUSES: SupplierDebtRecord["status"][] = [
  "Belum Lunas",
  "Cicilan",
  "Lunas",
];

const STATUS_BADGE: Record<SupplierDebtRecord["status"], string> = {
  "Belum Lunas": "bg-rose-50 text-rose-700 border-rose-200",
  Cicilan: "bg-amber-50 text-amber-800 border-amber-200",
  Lunas: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

function emptyDebtItem(): SupplierDebtItem {
  return {
    productId: undefined,
    warehouseCode: "",
    productName: "",
    size: "",
    qty: 1,
    purchasePrice: 0,
    subtotal: 0,
  };
}

export function SupplierDebtManager() {
  const [tab, setTab] = useState<"list" | "form">("list");
  const [debts, setDebts] = useState<SupplierDebtRecord[]>([]);
  const [products, setProducts] = useState<StockProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [items, setItems] = useState<SupplierDebtItem[]>([emptyDebtItem()]);
  const [paidStr, setPaidStr] = useState("");
  const [status, setStatus] = useState<SupplierDebtRecord["status"]>("Belum Lunas");
  const [note, setNote] = useState("");
  const [showMassImport, setShowMassImport] = useState(false);
  const [massImportText, setMassImportText] = useState("");
  const [massImportWarnings, setMassImportWarnings] = useState<string[]>([]);

  async function fetchAll() {
    setLoading(true);
    try {
      const [debtRes, stockRes] = await Promise.all([
        fetch("/api/supplier-debts"),
        fetch("/api/stock"),
      ]);
      if (debtRes.ok) {
        const d = await debtRes.json();
        setDebts(d.data || []);
      }
      if (stockRes.ok) {
        const d = await stockRes.json();
        setProducts(d.data || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/supplier-debts"), fetch("/api/stock")])
      .then(async ([debtRes, stockRes]) => {
        if (!active) return;
        if (debtRes.ok) {
          const d = await debtRes.json();
          setDebts(d.data || []);
        }
        if (stockRes.ok) {
          const d = await stockRes.json();
          setProducts(d.data || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    let totalOrder = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    for (const d of debts) {
      totalOrder += d.totalAmount;
      totalPaid += d.paidAmount;
      totalRemaining += d.remainingDebt;
    }
    return { totalOrder, totalPaid, totalRemaining };
  }, [debts]);

  const formTotals = useMemo(() => {
    const totalAmount = items.reduce(
      (sum, item) => sum + item.qty * item.purchasePrice,
      0
    );
    const paidAmount = parseRupiahToInt(paidStr);
    const remainingDebt = Math.max(0, totalAmount - paidAmount);
    return { totalAmount, paidAmount, remainingDebt };
  }, [items, paidStr]);

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debts.filter((d) => {
      const matchStatus = statusFilter === "ALL" || d.status === statusFilter;
      const matchText =
        !q ||
        d.supplierName.toLowerCase().includes(q) ||
        d.itemsJson.some(
          (i) =>
            i.warehouseCode.toLowerCase().includes(q) ||
            i.productName.toLowerCase().includes(q)
        );
      return matchStatus && matchText;
    });
  }, [debts, search, statusFilter]);

  function resetForm() {
    setEditingId(null);
    setDate(todayISO());
    setDueDate("");
    setSupplierName("");
    setItems([emptyDebtItem()]);
    setPaidStr("");
    setStatus("Belum Lunas");
    setNote("");
  }

  function startCreate() {
    resetForm();
    setFeedback(null);
    setTab("form");
  }

  function startEdit(debt: SupplierDebtRecord) {
    setEditingId(debt.id);
    setDate(debt.date);
    setDueDate(debt.dueDate || "");
    setSupplierName(debt.supplierName);
    setItems(debt.itemsJson.length > 0 ? debt.itemsJson : [emptyDebtItem()]);
    setPaidStr(
      debt.paidAmount > 0 ? formatRupiahInput(String(debt.paidAmount)) : ""
    );
    setStatus(debt.status);
    setNote(debt.note || "");
    setFeedback(null);
    setTab("form");
  }

  function updateItem(idx: number, patch: Partial<SupplierDebtItem>) {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        next.subtotal = Math.round(next.qty * next.purchasePrice);
        return next;
      })
    );
  }

  function handleSelectProduct(idx: number, prodIdStr: string) {
    const prod = products.find((p) => String(p.id) === prodIdStr);
    if (!prod) return;
    const currentSize = items[idx]?.size || "";
    updateItem(idx, {
      productId: prod.id,
      warehouseCode: prod.warehouseCode || "",
      productName: prod.name,
      purchasePrice: resolvePurchasePrice(prod, currentSize),
    });
  }

  function handleSizeChange(idx: number, newSize: string) {
    const row = items[idx];
    const prod = products.find((p) => p.id === row?.productId);
    if (prod) {
      updateItem(idx, {
        size: newSize,
        purchasePrice: resolvePurchasePrice(prod, newSize),
      });
    } else {
      updateItem(idx, { size: newSize });
    }
  }

  function handleApplyMassImport() {
    setFeedback(null);
    setMassImportWarnings([]);
    if (!massImportText.trim()) {
      setFeedback({
        type: "err",
        text: "Tempel daftar orderan terlebih dahulu.",
      });
      return;
    }

    const parsed = parseOutgoingStockText(massImportText, products);
    const warnings: string[] = [];
    const importedItems: SupplierDebtItem[] = [];

    for (const row of parsed) {
      if (row.status !== "ok" || !row.productId || !row.matchedSize || row.qty <= 0) {
        warnings.push(`Baris ${row.lineNo} (${row.rawLine}): ${row.error || "Format tidak valid"}`);
        continue;
      }
      const prod = products.find((p) => p.id === row.productId);
      if (!prod) continue;
      const purchasePrice = resolvePurchasePrice(prod, row.matchedSize);
      importedItems.push({
        productId: prod.id,
        warehouseCode: prod.warehouseCode || row.warehouseCode,
        productName: prod.name,
        size: row.matchedSize,
        qty: row.qty,
        purchasePrice,
        subtotal: row.qty * purchasePrice,
      });
    }

    if (warnings.length > 0) {
      setMassImportWarnings(warnings);
    }

    if (importedItems.length === 0) {
      setFeedback({
        type: "err",
        text: "Tidak ada item yang cocok dengan produk di Management Stok.",
      });
      return;
    }

    setItems((prev) => {
      const existingNonEmpty = prev.filter(
        (i) => i.productName.trim() !== "" || i.warehouseCode.trim() !== ""
      );
      return [...existingNonEmpty, ...importedItems];
    });
    setMassImportText("");
    setShowMassImport(false);
    setFeedback({
      type: "ok",
      text: `${importedItems.length} item berhasil diambil dari Management Stok.`,
    });
  }

  async function handleSave() {
    setFeedback(null);
    const validItems = items.filter(
      (i) => i.productName.trim() && i.qty > 0
    );
    if (!date || !supplierName.trim() || validItems.length === 0) {
      setFeedback({
        type: "err",
        text: "Tanggal order, nama supplier, dan minimal 1 item wajib diisi.",
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingId
        ? `/api/supplier-debts/${editingId}`
        : "/api/supplier-debts";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          dueDate,
          supplierName: supplierName.trim(),
          itemsJson: validItems,
          paidAmount: formTotals.paidAmount,
          status,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "Gagal menyimpan data hutang supplier.",
        });
        return;
      }

      await fetchAll();
      setFeedback({
        type: "ok",
        text: editingId
          ? "Data hutang supplier diperbarui."
          : "Orderan hutang supplier berhasil dicatat.",
      });
      resetForm();
      setTab("list");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(debt: SupplierDebtRecord) {
    if (
      !window.confirm(
        `Hapus catatan orderan supplier "${debt.supplierName}" (${formatRupiah(debt.totalAmount)})?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/supplier-debts/${debt.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setDebts((prev) => prev.filter((x) => x.id !== debt.id));
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
            Hutang Supplier
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Rekap orderan ke supplier berdasarkan harga beli produk, kode gudang, dan sisa hutang.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("list")}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold border transition-colors ${
              tab === "list"
                ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
            }`}
          >
            Daftar Hutang ({debts.length})
          </button>
          <button
            type="button"
            onClick={startCreate}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold border transition-colors ${
              tab === "form" && !editingId
                ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                : "bg-white text-[#2A2B2D] border-[#2A2B2D] hover:bg-[#2A2B2D]/5"
            }`}
          >
            + Catat Orderan
          </button>
        </div>
      </div>

      {/* Ringkasan Hutang */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Total Orderan Supplier
          </p>
          <p className="text-xl font-bold text-gray-900 tabular-nums mt-1">
            {formatRupiah(summary.totalOrder)}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Sudah Dibayar
          </p>
          <p className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
            {formatRupiah(summary.totalPaid)}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Sisa Hutang Belum Lunas
          </p>
          <p className="text-xl font-bold text-rose-700 tabular-nums mt-1">
            {formatRupiah(summary.totalRemaining)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-4 py-3 text-sm border ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === "list" ? (
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama supplier, kode gudang, atau produk..."
              className="flex-1 min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm bg-white sm:w-44"
            >
              <option value="ALL">Semua Status</option>
              {DEBT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-gray-500">
              Memuat data hutang supplier...
            </div>
          ) : filteredDebts.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-500">
              Belum ada catatan orderan ke supplier.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDebts.map((debt) => (
                <div
                  key={debt.id}
                  className="border border-gray-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-gray-900">
                          {debt.supplierName}
                        </h3>
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${STATUS_BADGE[debt.status]}`}
                        >
                          {debt.status}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Tgl Order: {formatDateID(debt.date)}
                        {debt.dueDate
                          ? ` · Jatuh Tempo: ${formatDateID(debt.dueDate)}`
                          : ""}
                        {debt.note ? ` · ${debt.note}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(debt)}
                        className="min-h-[38px] px-3 rounded-lg border border-[#2A2B2D]/30 text-xs font-semibold text-[#2A2B2D] hover:bg-[#2A2B2D]/5"
                      >
                        Edit / Bayar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(debt)}
                        className="min-h-[38px] px-3 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>

                  {/* Daftar Item Orderan */}
                  <div className="overflow-x-auto border-t border-gray-100 pt-2">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="text-gray-500 uppercase">
                          <th className="py-1.5 pr-3 font-semibold">Kode Gudang</th>
                          <th className="py-1.5 px-2 font-semibold">Produk</th>
                          <th className="py-1.5 px-2 font-semibold">Ukuran</th>
                          <th className="py-1.5 px-2 font-semibold text-right">Qty</th>
                          <th className="py-1.5 px-2 font-semibold text-right">Harga Beli</th>
                          <th className="py-1.5 pl-2 font-semibold text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {debt.itemsJson.map((it, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 pr-3 font-mono font-semibold text-[#2A2B2D]">
                              {it.warehouseCode || "-"}
                            </td>
                            <td className="py-1.5 px-2 font-medium text-gray-900">
                              {it.productName}
                            </td>
                            <td className="py-1.5 px-2 text-gray-600">
                              {it.size || "-"}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums">
                              {it.qty}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums">
                              {formatRupiah(it.purchasePrice)}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-semibold tabular-nums">
                              {formatRupiah(it.subtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Ringkasan Nominal */}
                  <div className="flex flex-wrap justify-end gap-4 sm:gap-6 pt-2 border-t border-gray-100 text-xs sm:text-sm">
                    <div>
                      <span className="text-gray-500">Total: </span>
                      <strong className="tabular-nums text-gray-900">
                        {formatRupiah(debt.totalAmount)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Dibayar: </span>
                      <strong className="tabular-nums text-emerald-700">
                        {formatRupiah(debt.paidAmount)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Sisa Hutang: </span>
                      <strong className="tabular-nums text-rose-700">
                        {formatRupiah(debt.remainingDebt)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Form Tambah / Edit Orderan Supplier */
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-gray-200 pb-4">
            <h2 className="text-lg font-bold text-gray-900">
              {editingId ? "Edit Orderan & Pembayaran Hutang" : "Catat Orderan ke Supplier"}
            </h2>
            <button
              type="button"
              onClick={() => setTab("list")}
              className="min-h-[44px] px-3 text-sm font-medium text-gray-600 hover:text-gray-900"
            >
              Kembali
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Nama Supplier
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Contoh: Distributor Alisan Pusat"
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Tanggal Order
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Jatuh Tempo (Opsional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          {/* Item Orderan */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wide text-gray-700">
                Item Orderan (Ambil dari Management Produk)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMassImport((v) => !v)}
                  className="min-h-[44px] px-3.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-800 hover:bg-gray-50"
                >
                  {showMassImport ? "Tutup Import Massal" : "Import Massal (Teks)"}
                </button>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, emptyDebtItem()])}
                  className="min-h-[44px] px-3.5 rounded-lg border border-[#2A2B2D] text-xs font-semibold text-[#2A2B2D] hover:bg-[#2A2B2D]/5"
                >
                  + Tambah Item
                </button>
              </div>
            </div>

            {showMassImport && (
              <div className="rounded-xl border border-[#2A2B2D]/30 bg-[#2A2B2D]/5 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#2A2B2D] mb-1">
                    Import Orderan Massal dari Produk Stok (Format: [Kode Gudang], [Ukuran] ([Qty]))
                  </label>
                  <p className="text-xs text-gray-600 mb-2">
                    Syarat: Kode Gudang &amp; ukuran sudah terdaftar di Management Stok. Harga Beli otomatis menyesuaikan Standar (14–16) atau Jumbo (16½–17½).
                  </p>
                  <textarea
                    rows={5}
                    value={massImportText}
                    onChange={(e) => setMassImportText(e.target.value)}
                    placeholder={`B1, 16 (5)\nPUTIH, 16½ (3)\nC6, 15½ (10)`}
                    className="w-full rounded-lg border border-gray-300 p-3 text-sm font-mono bg-white"
                  />
                </div>
                {massImportWarnings.length > 0 && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                    <p className="font-semibold">Sebagian baris tidak masuk:</p>
                    {massImportWarnings.map((w, i) => (
                      <p key={i}>{w}</p>
                    ))}
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleApplyMassImport}
                    className="min-h-[44px] px-4 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-xs font-semibold"
                  >
                    Ambil dari Stok &amp; Masukkan ke Item
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 sm:p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Pilih Produk (Otomatis isi Kode Gudang & Harga Beli)
                      </label>
                      <select
                        value={item.productId || ""}
                        onChange={(e) => handleSelectProduct(idx, e.target.value)}
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                      >
                        <option value="">- Pilih dari Master Produk -</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.warehouseCode ? `[${p.warehouseCode}] ` : ""}
                            {p.name} ({formatRupiah(p.purchasePrice || 0)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Kode Gudang
                      </label>
                      <input
                        type="text"
                        value={item.warehouseCode}
                        onChange={(e) =>
                          updateItem(idx, { warehouseCode: e.target.value })
                        }
                        placeholder="B1 / PUTIH"
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white font-mono"
                      />
                    </div>

                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Nama Produk
                      </label>
                      <input
                        type="text"
                        value={item.productName}
                        onChange={(e) =>
                          updateItem(idx, { productName: e.target.value })
                        }
                        placeholder="Nama produk Alisan"
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Ukuran
                      </label>
                      <input
                        type="text"
                        list={`debt-sizes-${idx}`}
                        value={item.size}
                        onChange={(e) => handleSizeChange(idx, e.target.value)}
                        placeholder="15½ / L"
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                      />
                      <datalist id={`debt-sizes-${idx}`}>
                        {ALISAN_SIZE_OPTIONS.map((s) => (
                          <option key={s.paired} value={s.paired} />
                        ))}
                        {ALISAN_SIZE_OPTIONS.map((s) => (
                          <option key={s.numeric} value={s.numeric} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Kuantiti
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) =>
                          updateItem(idx, {
                            qty: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Harga Beli (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={item.purchasePrice}
                        onChange={(e) =>
                          updateItem(idx, {
                            purchasePrice: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                      />
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Jumlah Hutang
                      </span>
                      <div className="min-h-[44px] flex items-center text-sm font-bold tabular-nums text-gray-900">
                        {formatRupiah(item.qty * item.purchasePrice)}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Hapus item"
                          className="h-11 w-11 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pembayaran & Catatan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            <div className="lg:col-span-6 space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                  Status Pembayaran
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as SupplierDebtRecord["status"])
                  }
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                >
                  {DEBT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="No. PO / Keterangan transfer"
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="lg:col-span-6 bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Total Tagihan Order</span>
                <span className="text-lg font-bold tabular-nums text-gray-900">
                  {formatRupiah(formTotals.totalAmount)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Sudah Dibayar / Cicilan (Rp)
                </label>
                <input
                  type="text"
                  value={paidStr}
                  onChange={(e) => {
                    const formatted = formatRupiahInput(e.target.value);
                    setPaidStr(formatted);
                    const val = parseRupiahToInt(formatted);
                    if (val >= formTotals.totalAmount && formTotals.totalAmount > 0) {
                      setStatus("Lunas");
                    } else if (val > 0) {
                      setStatus("Cicilan");
                    } else {
                      setStatus("Belum Lunas");
                    }
                  }}
                  placeholder="Rp 0"
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                />
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-gray-200">
                <span className="font-bold text-rose-700">Sisa Hutang</span>
                <span className="text-lg font-bold tabular-nums text-rose-700">
                  {formatRupiah(formTotals.remainingDebt)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-200">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="min-h-[44px] px-6 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Orderan Supplier"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
