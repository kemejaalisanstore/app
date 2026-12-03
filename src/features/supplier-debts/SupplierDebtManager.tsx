"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ModernSelect } from "@/components/ModernSelect";
import { ToastBanner } from "@/components/ToastBanner";
import type { SupplierAdditionalFee, SupplierDebtItem } from "@/db/schema";
import { parseOutgoingStockText } from "@/features/stock/import-parser";
import {
  ALISAN_NUMERIC_SIZES,
  getAlisanSizeOrder,
  isJumboSize,
  toAlisanNumericSize,
} from "@/lib/alisan-sizes";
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
  additionalFeesJson?: SupplierAdditionalFee[];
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

function sortDebtItems(list: SupplierDebtItem[]): SupplierDebtItem[] {
  return [...list].sort((a, b) => {
    const codeA = (a.warehouseCode || "").trim();
    const codeB = (b.warehouseCode || "").trim();
    if (codeA && !codeB) return -1;
    if (!codeA && codeB) return 1;
    const codeCmp = codeA.localeCompare(codeB, "id", {
      numeric: true,
      sensitivity: "base",
    });
    if (codeCmp !== 0) return codeCmp;
    return getAlisanSizeOrder(a.size) - getAlisanSizeOrder(b.size);
  });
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

const DEBT_STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: "Semua Status" },
  ...DEBT_STATUSES.map((s) => ({ value: s, label: s })),
];

const DEBT_STATUS_OPTIONS = DEBT_STATUSES.map((s) => ({ value: s, label: s }));

const ALISAN_SIZE_SELECT_OPTIONS = ALISAN_NUMERIC_SIZES.map((s) => ({
  value: s,
  label: s,
}));

function DebtActionMenu({
  supplierName,
  isPaidOff,
  onMarkPaid,
  onEdit,
  onDelete,
}: {
  supplierName: string;
  isPaidOff: boolean;
  onMarkPaid: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Aksi untuk ${supplierName}`}
        className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer transition-colors"
      >
        <svg
          className="w-5 h-5"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="10" cy="4.5" r="1.5" />
          <circle cx="10" cy="10" r="1.5" />
          <circle cx="10" cy="15.5" r="1.5" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-44 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg z-40"
        >
          {!isPaidOff && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onMarkPaid();
              }}
              className="w-full min-h-[40px] flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer transition-colors"
            >
              <svg
                className="w-4 h-4 text-emerald-600 shrink-0"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7.5" />
                <path
                  d="M6.8 10.2l2.1 2.1 4.3-4.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Tandai Lunas</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="w-full min-h-[40px] flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-zinc-800 hover:bg-zinc-100 cursor-pointer transition-colors"
          >
            <svg
              className="w-4 h-4 text-zinc-600 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path
                d="M11 4H4.5A1.5 1.5 0 0 0 3 5.5v10A1.5 1.5 0 0 0 4.5 17h10a1.5 1.5 0 0 0 1.5-1.5V9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M14.7 3.3a1.5 1.5 0 0 1 2.1 2.1L10 12.2l-2.8.7.7-2.8 6.8-6.8z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Edit / Bayar</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="w-full min-h-[40px] flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
          >
            <svg
              className="w-4 h-4 text-rose-600 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path
                d="M4 6h12M8 6V4.5A1.5 1.5 0 0 1 9.5 3h1A1.5 1.5 0 0 1 12 4.5V6m2.5 0-.7 9.6A1.5 1.5 0 0 1 12.3 17H7.7a1.5 1.5 0 0 1-1.5-1.4L5.5 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Hapus</span>
          </button>
        </div>
      )}
    </div>
  );
}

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
  const [supplierFilter, setSupplierFilter] = useState<string>("ALL");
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
  const [additionalFees, setAdditionalFees] = useState<SupplierAdditionalFee[]>(
    []
  );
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
    const itemsTotal = items.reduce(
      (sum, item) => sum + item.qty * item.purchasePrice,
      0
    );
    const additionalTotal = additionalFees.reduce(
      (sum, fee) => sum + (Number(fee.amount) || 0),
      0
    );
    const totalAmount = itemsTotal + additionalTotal;
    const paidAmount = parseRupiahToInt(paidStr);
    const remainingDebt = Math.max(0, totalAmount - paidAmount);
    return { itemsTotal, additionalTotal, totalAmount, paidAmount, remainingDebt };
  }, [items, additionalFees, paidStr]);

  const supplierFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of debts) {
      const clean = d.supplierName.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, clean);
      }
    }
    const entries = Array.from(map.entries()).sort((a, b) =>
      a[1].localeCompare(b[1], "id", { sensitivity: "base" })
    );
    return [
      { value: "ALL", label: "Semua Supplier" },
      ...entries.map(([key, label]) => ({ value: key, label })),
    ];
  }, [debts]);

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debts.filter((d) => {
      const matchSupplier =
        supplierFilter === "ALL" ||
        d.supplierName.trim().toLowerCase() === supplierFilter;
      const matchStatus = statusFilter === "ALL" || d.status === statusFilter;
      const matchText =
        !q ||
        d.supplierName.toLowerCase().includes(q) ||
        d.itemsJson.some(
          (i) =>
            i.warehouseCode.toLowerCase().includes(q) ||
            i.productName.toLowerCase().includes(q)
        );
      return matchSupplier && matchStatus && matchText;
    });
  }, [debts, search, supplierFilter, statusFilter]);

  const isFiltered =
    supplierFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    search.trim() !== "";

  const filteredSummary = useMemo(() => {
    let totalOrder = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    for (const d of filteredDebts) {
      totalOrder += d.totalAmount;
      totalPaid += d.paidAmount;
      totalRemaining += d.remainingDebt;
    }
    return { totalOrder, totalPaid, totalRemaining };
  }, [filteredDebts]);

  function resetForm() {
    setEditingId(null);
    setDate(todayISO());
    setDueDate("");
    setSupplierName("");
    setItems([emptyDebtItem()]);
    setAdditionalFees([]);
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
    setItems(
      debt.itemsJson.length > 0
        ? debt.itemsJson.map((it) => ({
            ...it,
            size: toAlisanNumericSize(it.size),
          }))
        : [emptyDebtItem()]
    );
    setAdditionalFees(
      Array.isArray(debt.additionalFeesJson) ? debt.additionalFeesJson : []
    );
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
      const normalizedSize = toAlisanNumericSize(row.matchedSize);
      const purchasePrice = resolvePurchasePrice(prod, normalizedSize);
      importedItems.push({
        productId: prod.id,
        warehouseCode: prod.warehouseCode || row.warehouseCode,
        productName: prod.name,
        size: normalizedSize,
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
    const validItems = items
      .filter((i) => i.productName.trim() && i.qty > 0)
      .map((i) => ({
        ...i,
        size: toAlisanNumericSize(i.size),
      }));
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
          additionalFeesJson: additionalFees
            .map((f) => ({
              label: f.label.trim(),
              amount: Math.max(0, Math.round(Number(f.amount) || 0)),
            }))
            .filter((f) => f.label !== "" || f.amount > 0),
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

  async function handleMarkPaid(debt: SupplierDebtRecord) {
    setFeedback(null);
    const res = await fetch(`/api/supplier-debts/${debt.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: debt.date,
        dueDate: debt.dueDate || "",
        supplierName: debt.supplierName,
        itemsJson: debt.itemsJson,
        additionalFeesJson: debt.additionalFeesJson || [],
        paidAmount: debt.totalAmount,
        status: "Lunas",
        note: debt.note || "",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "err",
        text: data.error || "Gagal menandai hutang lunas.",
      });
      return;
    }
    setDebts((prev) =>
      prev.map((x) => (x.id === debt.id ? data.data : x))
    );
    setFeedback({
      type: "ok",
      text: `Hutang ke ${debt.supplierName} ditandai lunas (${formatRupiah(debt.totalAmount)}).`,
    });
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
      {/* Header (hanya tampil di mode Daftar Hutang) */}
      {tab === "list" && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950">
                Hutang Supplier
              </h1>
              <p className="text-sm text-zinc-500 mt-0.5">
                Rekap orderan ke supplier berdasarkan harga beli produk, kode gudang, dan sisa hutang.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startCreate}
                className="min-h-[44px] px-4 rounded-lg bg-[#18181B] hover:bg-black active:scale-[0.99] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path d="M10 4v12M4 10h12" strokeLinecap="round" />
                </svg>
                <span>Catat Orderan</span>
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
        </>
      )}

      <ToastBanner feedback={feedback} onClose={() => setFeedback(null)} />

      {tab === "list" ? (
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama supplier, kode gudang, atau produk..."
              className="flex-1 min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
            />
            <ModernSelect
              value={supplierFilter}
              onChange={setSupplierFilter}
              options={supplierFilterOptions}
              searchable
              searchPlaceholder="Cari supplier..."
              ariaLabel="Filter nama supplier"
              className="sm:w-52"
            />
            <ModernSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={DEBT_STATUS_FILTER_OPTIONS}
              ariaLabel="Filter status hutang"
              className="sm:w-44"
            />
          </div>

          {!loading && isFiltered && filteredDebts.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-zinc-900">
                  {supplierFilter !== "ALL"
                    ? `Total Hutang ${supplierFilterOptions.find((o) => o.value === supplierFilter)?.label || ""}`
                    : "Total Hasil Filter"}
                </span>
                <span className="text-zinc-500">
                  ({filteredDebts.length} orderan)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSupplierFilter("ALL");
                    setStatusFilter("ALL");
                  }}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-950 underline cursor-pointer ml-1"
                >
                  Reset
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4 tabular-nums">
                <div>
                  <span className="text-zinc-500">Total: </span>
                  <strong className="text-zinc-900">
                    {formatRupiah(filteredSummary.totalOrder)}
                  </strong>
                </div>
                {filteredSummary.totalPaid > 0 && (
                  <>
                    <div>
                      <span className="text-zinc-500">Dibayar: </span>
                      <strong className="text-emerald-700">
                        {formatRupiah(filteredSummary.totalPaid)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-zinc-500">Sisa Hutang: </span>
                      <strong className="text-rose-700">
                        {formatRupiah(filteredSummary.totalRemaining)}
                      </strong>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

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
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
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

                    <DebtActionMenu
                      supplierName={debt.supplierName}
                      isPaidOff={
                        debt.status === "Lunas" && debt.remainingDebt === 0
                      }
                      onMarkPaid={() => handleMarkPaid(debt)}
                      onEdit={() => startEdit(debt)}
                      onDelete={() => handleDelete(debt)}
                    />
                  </div>

                  {/* Daftar Item Orderan (table-fixed agar kolom lurus seragam di semua kartu) */}
                  <div className="overflow-x-auto border-t border-gray-100 pt-2">
                    <table className="w-full md:min-w-[640px] table-fixed text-xs text-left border-collapse">
                      <thead>
                        <tr className="text-gray-500 uppercase">
                          <th className="py-1.5 pr-2 md:pr-3 font-semibold w-[84px] md:w-[110px]">
                            Kode
                          </th>
                          <th className="hidden md:table-cell py-1.5 px-2 font-semibold">
                            Produk
                          </th>
                          <th className="py-1.5 px-1.5 md:px-2 font-semibold text-center w-[64px] md:w-[84px]">
                            Ukuran
                          </th>
                          <th className="py-1.5 px-1.5 md:px-2 font-semibold text-center w-[48px] md:w-[64px]">
                            Qty
                          </th>
                          <th className="hidden md:table-cell py-1.5 px-2 font-semibold text-center md:w-[120px]">
                            Harga
                          </th>
                          <th className="py-1.5 pl-1.5 md:pl-2 font-semibold text-right w-[104px] md:w-[128px]">
                            Subtotal
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {sortDebtItems(debt.itemsJson).map((it, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 pr-2 md:pr-3 font-mono font-semibold text-[#2A2B2D] truncate">
                              {it.warehouseCode || "-"}
                            </td>
                            <td className="hidden md:table-cell py-1.5 px-2 font-medium text-gray-900 truncate">
                              {it.productName}
                            </td>
                            <td className="py-1.5 px-1.5 md:px-2 text-center text-gray-700 font-medium tabular-nums">
                              {toAlisanNumericSize(it.size) || "-"}
                            </td>
                            <td className="py-1.5 px-1.5 md:px-2 text-center tabular-nums">
                              {it.qty}
                            </td>
                            <td className="hidden md:table-cell py-1.5 px-2 text-center tabular-nums">
                              {formatRupiah(it.purchasePrice)}
                            </td>
                            <td className="py-1.5 pl-1.5 md:pl-2 text-right font-semibold tabular-nums">
                              {formatRupiah(it.subtotal)}
                            </td>
                          </tr>
                        ))}
                        {Array.isArray(debt.additionalFeesJson) &&
                          debt.additionalFeesJson.map((fee, fIdx) => (
                            <tr key={`fee-${fIdx}`} className="bg-zinc-50/60">
                              <td className="py-1.5 pr-2 md:pr-3 text-[11px] font-semibold uppercase text-zinc-400">
                                Additional
                              </td>
                              <td
                                colSpan={2}
                                className="md:hidden py-1.5 px-1.5 text-zinc-700 font-medium truncate"
                              >
                                {fee.label || "Biaya Tambahan"}
                              </td>
                              <td
                                colSpan={4}
                                className="hidden md:table-cell py-1.5 px-2 text-zinc-700 font-medium"
                              >
                                {fee.label || "Biaya Tambahan"}
                              </td>
                              <td className="py-1.5 pl-1.5 md:pl-2 text-right font-semibold tabular-nums text-zinc-900">
                                {formatRupiah(fee.amount)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Ringkasan Nominal: jika Dibayar Rp 0, tampilkan hanya Total saja */}
                  <div className="flex flex-wrap justify-end gap-4 sm:gap-6 pt-2 border-t border-gray-100 text-xs sm:text-sm">
                    <div>
                      <span className="text-gray-500">Total: </span>
                      <strong className="tabular-nums text-gray-900">
                        {formatRupiah(debt.totalAmount)}
                      </strong>
                    </div>
                    {debt.paidAmount > 0 && (
                      <>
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
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Form Tambah / Edit Orderan Supplier */
        <div className="space-y-5">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setTab("list")}
              aria-label="Kembali ke Hutang Supplier"
              className="w-10 h-10 mt-0.5 rounded-lg inline-flex items-center justify-center text-zinc-700 hover:text-zinc-950 hover:bg-zinc-200/70 transition-colors cursor-pointer shrink-0"
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                aria-hidden="true"
              >
                <path
                  d="M15.5 10h-11m0 0l4.5 4.5M4.5 10L9 5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950">
                {editingId
                  ? "Edit Hutang Supplier"
                  : "Catat Orderan ke Supplier"}
              </h1>
              <p className="text-sm text-zinc-500 mt-0.5">
                {editingId
                  ? `Perbarui rincian orderan dan pembayaran hutang ke ${supplierName || "supplier"}`
                  : "Catat orderan kemeja ke supplier beserta biaya tambahan dan pembayaran"}
              </p>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-6">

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
                    Syarat: Kode Gudang &amp; ukuran sudah terdaftar di Management Stok. Harga Beli otomatis menyesuaikan Standar (13½–16) atau Jumbo (16½–17½).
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
                      <ModernSelect
                        value={item.productId ? String(item.productId) : ""}
                        onChange={(val) => handleSelectProduct(idx, val)}
                        placeholder="- Pilih dari Master Produk -"
                        searchable
                        searchPlaceholder="Cari kode gudang, nama produk, atau SKU..."
                        options={products.map((p) => ({
                          value: String(p.id),
                          label: `${p.warehouseCode ? `[${p.warehouseCode}] ` : ""}${p.name} (${formatRupiah(p.purchasePrice || 0)})`,
                          searchText: `${p.warehouseCode} ${p.name} ${p.sku}`,
                        }))}
                        ariaLabel="Pilih produk dari master"
                      />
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
                      <ModernSelect
                        value={toAlisanNumericSize(item.size)}
                        onChange={(val) => handleSizeChange(idx, val)}
                        placeholder="Pilih ukuran"
                        options={ALISAN_SIZE_SELECT_OPTIONS}
                        ariaLabel="Ukuran Alisan"
                      />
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
                          title="Hapus item"
                          className="h-11 w-11 rounded-lg inline-flex items-center justify-center text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            aria-hidden="true"
                          >
                            <path
                              d="M4 6h12M8 6V4.5A1.5 1.5 0 0 1 9.5 3h1A1.5 1.5 0 0 1 12 4.5V6m2.5 0-.7 9.6A1.5 1.5 0 0 1 12.3 17H7.7a1.5 1.5 0 0 1-1.5-1.4L5.5 6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Biaya Tambahan (Additional: Packing, Parkir Gojek, dll - bisa lebih dari satu) */}
          <div className="space-y-3 pt-2 border-t border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-gray-700">
                  Biaya Tambahan / Additional (Opsional)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Misalnya biaya packing, parkir gojek, atau biaya lain di luar harga barang.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setAdditionalFees((prev) => [...prev, { label: "", amount: 0 }])
                }
                className="min-h-[44px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
              >
                + Tambah Additional
              </button>
            </div>

            {additionalFees.length > 0 && (
              <div className="space-y-2.5">
                {additionalFees.map((fee, fIdx) => (
                  <div
                    key={fIdx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end rounded-xl border border-zinc-200 bg-zinc-50/60 p-3"
                  >
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Keterangan Additional
                      </label>
                      <input
                        type="text"
                        value={fee.label}
                        onChange={(e) =>
                          setAdditionalFees((prev) =>
                            prev.map((row, i) =>
                              i === fIdx ? { ...row, label: e.target.value } : row
                            )
                          )
                        }
                        placeholder="Contoh: Biaya Packing, Parkir Gojek"
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                        Nominal (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={fee.amount || ""}
                        onChange={(e) =>
                          setAdditionalFees((prev) =>
                            prev.map((row, i) =>
                              i === fIdx
                                ? {
                                    ...row,
                                    amount: Math.max(0, Number(e.target.value) || 0),
                                  }
                                : row
                            )
                          )
                        }
                        placeholder="0"
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setAdditionalFees((prev) =>
                            prev.filter((_, i) => i !== fIdx)
                          )
                        }
                        aria-label="Hapus biaya tambahan"
                        title="Hapus biaya tambahan"
                        className="h-11 w-11 rounded-lg inline-flex items-center justify-center text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
                      >
                        <svg
                          className="w-4 h-4"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          aria-hidden="true"
                        >
                          <path
                            d="M4 6h12M8 6V4.5A1.5 1.5 0 0 1 9.5 3h1A1.5 1.5 0 0 1 12 4.5V6m2.5 0-.7 9.6A1.5 1.5 0 0 1 12.3 17H7.7a1.5 1.5 0 0 1-1.5-1.4L5.5 6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pembayaran & Catatan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            <div className="lg:col-span-6 space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                  Status Pembayaran
                </label>
                <ModernSelect
                  value={status}
                  onChange={(val) =>
                    setStatus(val as SupplierDebtRecord["status"])
                  }
                  options={DEBT_STATUS_OPTIONS}
                  ariaLabel="Status pembayaran"
                />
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
              {formTotals.additionalTotal > 0 && (
                <div className="space-y-1 text-xs text-gray-600 pb-2 border-b border-gray-200">
                  <div className="flex justify-between">
                    <span>Subtotal Item</span>
                    <span className="tabular-nums font-medium text-gray-800">
                      {formatRupiah(formTotals.itemsTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Additional</span>
                    <span className="tabular-nums font-medium text-gray-800">
                      {formatRupiah(formTotals.additionalTotal)}
                    </span>
                  </div>
                </div>
              )}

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
              onClick={() => setTab("list")}
              className="min-h-[44px] px-5 rounded-lg border border-zinc-200 text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="min-h-[44px] px-6 rounded-lg bg-[#18181B] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Orderan Supplier"}
            </button>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
