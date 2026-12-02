"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatDateID,
  formatRupiah,
  formatRupiahInput,
  parseRupiahToInt,
  todayISO,
} from "@/lib/format";

interface CashflowItem {
  id: number;
  date: string;
  type: "income" | "expense";
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  createdBy: string;
}

const INCOME_CATEGORIES = [
  "Penjualan Kemeja",
  "Pelunasan / DP",
  "Modal Tambahan",
  "Lainnya",
];

const EXPENSE_CATEGORIES = [
  "Kulakan / Belanja Stok Alisan",
  "Ongkos Kirim / Ekspedisi",
  "Packing & Perlengkapan",
  "Gaji / Komisi",
  "Operasional Toko",
  "Lainnya",
];

export function CashflowManager() {
  const [items, setItems] = useState<CashflowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [typeFilter, setTypeFilter] = useState<"ALL" | "income" | "expense">("ALL");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [type, setType] = useState<"income" | "expense">("income");
  const [category, setCategory] = useState(INCOME_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Transfer BCA");

  async function fetchCashflow() {
    setLoading(true);
    try {
      const res = await fetch("/api/cashflow");
      if (res.ok) {
        const d = await res.json();
        setItems(d.data || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/cashflow")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setItems(d.data || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const item of items) {
      if (item.type === "income") income += item.amount;
      else expense += item.amount;
    }
    return { income, expense, net: income - expense };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchType = typeFilter === "ALL" || item.type === typeFilter;
      const matchText =
        !q ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.paymentMethod.toLowerCase().includes(q);
      return matchType && matchText;
    });
  }, [items, typeFilter, search]);

  function openCreate() {
    setEditingId(null);
    setDate(todayISO());
    setType("income");
    setCategory(INCOME_CATEGORIES[0]);
    setDescription("");
    setAmountStr("");
    setPaymentMethod("Transfer BCA");
    setModalOpen(true);
  }

  function openEdit(item: CashflowItem) {
    setEditingId(item.id);
    setDate(item.date);
    setType(item.type);
    setCategory(item.category);
    setDescription(item.description);
    setAmountStr(formatRupiahInput(String(item.amount)));
    setPaymentMethod(item.paymentMethod);
    setModalOpen(true);
  }

  async function handleSave() {
    const amount = parseRupiahToInt(amountStr);
    if (!date || !category.trim() || amount <= 0) {
      setFeedback({
        type: "err",
        text: "Tanggal, kategori, dan nominal (> 0) wajib diisi.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const url = editingId ? `/api/cashflow/${editingId}` : "/api/cashflow";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          type,
          category,
          description,
          amount,
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal menyimpan transaksi." });
        return;
      }

      setModalOpen(false);
      await fetchCashflow();
      setFeedback({
        type: "ok",
        text: editingId
          ? "Transaksi cashflow diperbarui."
          : "Transaksi cashflow ditambahkan.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: CashflowItem) {
    if (
      !window.confirm(
        `Hapus transaksi ${item.category} (${formatRupiah(item.amount)})?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/cashflow/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    }
  }

  const categoryChoices =
    type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
            Cashflow (Arus Kas)
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Pencatatan pemasukan dan pengeluaran bisnis (khusus Admin).
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] px-4 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-sm font-semibold self-start sm:self-auto"
        >
          + Catat Transaksi
        </button>
      </div>

      {/* Ringkasan Saldo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Total Pemasukan
          </p>
          <p className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
            {formatRupiah(summary.income)}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Total Pengeluaran
          </p>
          <p className="text-xl font-bold text-rose-700 tabular-nums mt-1">
            {formatRupiah(summary.expense)}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Saldo Bersih
          </p>
          <p className="text-xl font-bold text-[#2A2B2D] tabular-nums mt-1">
            {formatRupiah(summary.net)}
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

      <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kategori, keterangan, atau metode bayar..."
            className="flex-1 min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm bg-white sm:w-44"
          >
            <option value="ALL">Semua Arus</option>
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
          </select>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-gray-500">
            Memuat data cashflow...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            Belum ada transaksi cashflow.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                    <th className="py-3 pr-3 font-semibold">Tanggal</th>
                    <th className="py-3 px-3 font-semibold">Kategori & Keterangan</th>
                    <th className="py-3 px-3 font-semibold">Metode</th>
                    <th className="py-3 px-3 font-semibold text-right">Nominal</th>
                    <th className="py-3 pl-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50/70">
                      <td className="py-3.5 pr-3 text-gray-600 whitespace-nowrap">
                        {formatDateID(item.date)}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                              item.type === "income"
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {item.type === "income" ? "Masuk" : "Keluar"}
                          </span>
                          <span className="font-semibold text-gray-900">
                            {item.category}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-gray-500 mt-0.5">
                            {item.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-gray-600">
                        {item.paymentMethod}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right font-bold tabular-nums ${
                          item.type === "income"
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }`}
                      >
                        {item.type === "income" ? "+" : "-"}
                        {formatRupiah(item.amount)}
                      </td>
                      <td className="py-3.5 pl-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="min-h-[36px] px-2.5 rounded-md border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="min-h-[36px] px-2.5 rounded-md border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-3">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className="border border-gray-200 rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded mb-1 ${
                          item.type === "income"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {item.type === "income" ? "Masuk" : "Keluar"}
                      </span>
                      <p className="font-bold text-gray-900">{item.category}</p>
                      <p className="text-xs text-gray-500">
                        {formatDateID(item.date)} · {item.paymentMethod}
                      </p>
                    </div>
                    <p
                      className={`font-bold tabular-nums text-sm ${
                        item.type === "income"
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {item.type === "income" ? "+" : "-"}
                      {formatRupiah(item.amount)}
                    </p>
                  </div>
                  {item.description && (
                    <p className="text-xs text-gray-600">{item.description}</p>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="min-h-[44px] rounded-lg border border-gray-300 text-xs font-semibold text-gray-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="min-h-[44px] rounded-lg border border-rose-200 text-xs font-semibold text-rose-700"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal Form Cashflow */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-bold text-gray-900">
                {editingId ? "Edit Transaksi Cashflow" : "Catat Transaksi Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] px-3 rounded-lg text-sm text-gray-600 hover:bg-gray-100"
              >
                Tutup
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setType("income");
                    setCategory(INCOME_CATEGORIES[0]);
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold border ${
                    type === "income"
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white text-gray-700 border-gray-300"
                  }`}
                >
                  Pemasukan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType("expense");
                    setCategory(EXPENSE_CATEGORIES[0]);
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold border ${
                    type === "expense"
                      ? "bg-rose-700 text-white border-rose-700"
                      : "bg-white text-gray-700 border-gray-300"
                  }`}
                >
                  Pengeluaran
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                    Metode
                  </label>
                  <input
                    type="text"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    placeholder="Transfer BCA / Tunai"
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Kategori
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                >
                  {categoryChoices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="text"
                  value={amountStr}
                  onChange={(e) => setAmountStr(formatRupiahInput(e.target.value))}
                  placeholder="Rp 0"
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Keterangan
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Catatan tambahan (opsional)"
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-gray-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-medium text-gray-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
