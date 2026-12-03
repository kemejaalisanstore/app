"use client";

import { useEffect, useMemo, useState } from "react";
import { ModernSelect } from "@/components/ModernSelect";
import { ToastBanner } from "@/components/ToastBanner";
import { ALISAN_NUMERIC_SIZES, toAlisanNumericSize } from "@/lib/alisan-sizes";
import { formatDateID, formatRupiah } from "@/lib/format";
import { parseOutgoingStockText, type ParsedImportRow } from "./import-parser";

const SLEEVE_OPTIONS = [
  { value: "Lengan Panjang", label: "Lengan Panjang" },
  { value: "Lengan Pendek", label: "Lengan Pendek" },
  { value: "Lainnya", label: "Lainnya" },
];

const FIT_OPTIONS = [
  { value: "Reguler", label: "Reguler" },
  { value: "Slim Fit", label: "Slim Fit" },
  { value: "Lainnya", label: "Lainnya" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "Semua Status" },
  { value: "in_stock", label: "Tersedia" },
  { value: "low_stock", label: "Stok Menipis" },
  { value: "out_of_stock", label: "Habis" },
];

function formatAlisanSizeDisplay(label: string): string {
  return label.split("/")[0].trim();
}

// Sizes XXS (13½), XS (14), 2XL (16½), 3XL (17), 4XL (17½) are hidden in catalog chips when qty === 0.
const HIDE_WHEN_EMPTY_SIZES = new Set(["13½", "14", "16½", "17", "17½"]);

function getVisibleCatalogSizes(sizes: SizeStock[]): SizeStock[] {
  return sizes.filter((s) => {
    if (s.qty > 0) return true;
    const numeric = toAlisanNumericSize(s.sizeLabel);
    return !HIDE_WHEN_EMPTY_SIZES.has(numeric);
  });
}

interface SizeStock {
  id: number;
  productId: number;
  sizeLabel: string;
  qty: number;
}

interface ProductWithStock {
  id: number;
  sku: string;
  warehouseCode: string;
  name: string;
  sleeveType: string;
  fitType: string;
  uom: string;
  price: number;
  purchasePrice: number;
  jumboPrice: number;
  jumboPurchasePrice: number;
  minStock: number;
  sizes: SizeStock[];
  totalQty: number;
}

interface MutationRecord {
  id: number;
  productId: number;
  sizeLabel: string;
  type: "in" | "out" | "opname";
  qtyChange: number;
  qtyBefore: number;
  qtyAfter: number;
  note: string;
  createdBy: string;
  createdAt: string;
  productName: string | null;
  sku: string | null;
}

interface MassRow {
  productId: number;
  sizeLabel: string;
  qty: number;
}

interface NewProductDraft {
  tempId: string;
  sku: string;
  warehouseCode: string;
  name: string;
  sleeveType: string;
  fitType: string;
  uom: string;
  price: number;
  purchasePrice: number;
  jumboPrice: number;
  jumboPurchasePrice: number;
  minStock: number;
  initialQtys: Record<string, number>;
}

function createEmptyDraft(): NewProductDraft {
  return {
    tempId: Math.random().toString(36).slice(2, 9),
    sku: "",
    warehouseCode: "",
    name: "",
    sleeveType: "Lengan Panjang",
    fitType: "Reguler",
    uom: "Pcs",
    price: 0,
    purchasePrice: 0,
    jumboPrice: 0,
    jumboPurchasePrice: 0,
    minStock: 5,
    initialQtys: {},
  };
}

export function StockManager() {
  const [tab, setTab] = useState<
    "catalog" | "create" | "edit" | "reduce" | "opname" | "restock" | "history"
  >("catalog");
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [mutations, setMutations] = useState<MutationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "in_stock" | "low_stock" | "out_of_stock"
  >("all");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Multi-product creation state
  const [newProducts, setNewProducts] = useState<NewProductDraft[]>([
    createEmptyDraft(),
  ]);

  // Edit single product state
  const [editingProd, setEditingProd] = useState<ProductWithStock | null>(null);
  const [editSku, setEditSku] = useState("");
  const [editWarehouseCode, setEditWarehouseCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editSleeve, setEditSleeve] = useState("Lengan Panjang");
  const [editFit, setEditFit] = useState("Reguler");
  const [editUom, setEditUom] = useState("Pcs");
  const [editPrice, setEditPrice] = useState(0);
  const [editPurchasePrice, setEditPurchasePrice] = useState(0);
  const [editJumboPrice, setEditJumboPrice] = useState(0);
  const [editJumboPurchasePrice, setEditJumboPurchasePrice] = useState(0);
  const [editMinStock, setEditMinStock] = useState(5);

  // Mass reduce / restock / opname input mode & import state
  const [massInputMode, setMassInputMode] = useState<"import" | "manual">("import");
  const [importText, setImportText] = useState("");
  const [parsedImport, setParsedImport] = useState<ParsedImportRow[] | null>(null);
  const [massRows, setMassRows] = useState<MassRow[]>([
    { productId: 0, sizeLabel: "", qty: 1 },
  ]);
  const [massNote, setMassNote] = useState("");

  // Mass opname map: key `${productId}::${sizeLabel}` -> physical qty
  const [opnameMap, setOpnameMap] = useState<Record<string, string>>({});
  const [opnameNote, setOpnameNote] = useState("");

  async function fetchStock() {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/stock");
      if (res.ok) {
        const d = await res.json();
        setProducts(d.data || []);
        setMutations(d.mutations || []);
      } else {
        setLoadError("Gagal memuat data stok dari server.");
      }
    } catch {
      setLoadError("Koneksi terputus saat memuat data stok.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/stock")
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat data stok.");
        return res.json();
      })
      .then((d) => {
        if (active && d) {
          setProducts(d.data || []);
          setMutations(d.mutations || []);
          setLoadError(null);
        }
      })
      .catch(() => {
        if (active) setLoadError("Gagal memuat data stok dari server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        const matchQuery =
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.warehouseCode.toLowerCase().includes(q) ||
          p.sleeveType.toLowerCase().includes(q) ||
          p.fitType.toLowerCase().includes(q);
        if (!matchQuery) return false;
      }

      if (statusFilter === "out_of_stock") return p.totalQty === 0;
      if (statusFilter === "low_stock")
        return p.totalQty > 0 && p.totalQty <= p.minStock;
      if (statusFilter === "in_stock") return p.totalQty > p.minStock;
      return true;
    });
  }, [products, search, statusFilter]);

  function startCreatePage() {
    setNewProducts([createEmptyDraft()]);
    setFeedback(null);
    setTab("create");
  }

  function startEditPage(p: ProductWithStock) {
    setEditingProd(p);
    setEditSku(p.sku);
    setEditWarehouseCode(p.warehouseCode || "");
    setEditName(p.name);
    setEditSleeve(p.sleeveType);
    setEditFit(p.fitType);
    setEditUom(p.uom);
    setEditPrice(p.price);
    setEditPurchasePrice(p.purchasePrice || 0);
    setEditJumboPrice(p.jumboPrice || 0);
    setEditJumboPurchasePrice(p.jumboPurchasePrice || 0);
    setEditMinStock(p.minStock);
    setFeedback(null);
    setTab("edit");
  }

  function updateDraft(index: number, patch: Partial<NewProductDraft>) {
    setNewProducts((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  }

  function addAnotherDraft() {
    // Sensible defaults: inherit sleeve, fit, and prices from previous product if available
    const last = newProducts[newProducts.length - 1];
    const newDraft = createEmptyDraft();
    if (last) {
      newDraft.sleeveType = last.sleeveType;
      newDraft.fitType = last.fitType;
      newDraft.price = last.price;
      newDraft.purchasePrice = last.purchasePrice;
      newDraft.jumboPrice = last.jumboPrice;
      newDraft.jumboPurchasePrice = last.jumboPurchasePrice;
      newDraft.minStock = last.minStock;
    }
    setNewProducts((prev) => [...prev, newDraft]);
  }

  function removeDraft(index: number) {
    if (newProducts.length <= 1) return;
    setNewProducts((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveNewProducts() {
    // Validate that all drafts have names
    for (let i = 0; i < newProducts.length; i++) {
      const p = newProducts[i];
      if (!p.name.trim()) {
        setFeedback({
          type: "err",
          text: `Nama produk wajib diisi pada Produk #${i + 1}.`,
        });
        return;
      }
    }

    setSaving(true);
    setFeedback(null);
    try {
      const payloadProducts = newProducts.map((p) => {
        const sizesPayload = ALISAN_NUMERIC_SIZES.map((label) => ({
          sizeLabel: label,
          qty: Math.max(0, Number(p.initialQtys[label]) || 0),
        }));

        return {
          sku: p.sku.trim(),
          warehouseCode: p.warehouseCode.trim(),
          name: p.name.trim(),
          sleeveType: p.sleeveType,
          fitType: p.fitType,
          uom: p.uom,
          price: p.price,
          purchasePrice: p.purchasePrice,
          jumboPrice: p.jumboPrice,
          jumboPurchasePrice: p.jumboPurchasePrice,
          minStock: p.minStock,
          sizes: sizesPayload,
        };
      });

      const res = await fetch("/api/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ products: payloadProducts }),
      });

      const resData = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: resData.error || "Gagal menyimpan produk baru.",
        });
        return;
      }

      const totalCount = resData.count || payloadProducts.length;
      setFeedback({
        type: "ok",
        text: `Berhasil menambahkan ${totalCount} produk baru ke stok.`,
      });
      setNewProducts([createEmptyDraft()]);
      setTab("catalog");
      await fetchStock();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEditProduct() {
    if (!editingProd) return;
    if (!editName.trim()) {
      setFeedback({ type: "err", text: "Nama produk wajib diisi." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/stock/${editingProd.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: editSku,
          warehouseCode: editWarehouseCode,
          name: editName,
          sleeveType: editSleeve,
          fitType: editFit,
          uom: editUom,
          price: editPrice,
          purchasePrice: editPurchasePrice,
          jumboPrice: editJumboPrice,
          jumboPurchasePrice: editJumboPurchasePrice,
          minStock: editMinStock,
        }),
      });

      if (!res.ok) {
        const d = await res.json();
        setFeedback({ type: "err", text: d.error || "Gagal update produk." });
        return;
      }

      setFeedback({ type: "ok", text: `Produk ${editName} berhasil diperbarui.` });
      setEditingProd(null);
      setTab("catalog");
      await fetchStock();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(p: ProductWithStock) {
    if (!window.confirm(`Hapus produk "${p.name}" beserta seluruh data stoknya?`)) {
      return;
    }
    const res = await fetch(`/api/stock/${p.id}`, { method: "DELETE" });
    if (res.ok) {
      setFeedback({ type: "ok", text: `Produk ${p.name} dihapus.` });
      await fetchStock();
    }
  }

  function updateMassRow(idx: number, patch: Partial<MassRow>) {
    setMassRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (patch.productId !== undefined && patch.productId !== row.productId) {
          const prod = products.find((p) => p.id === patch.productId);
          next.sizeLabel = prod?.sizes[0]?.sizeLabel || ALISAN_NUMERIC_SIZES[0];
        }
        return next;
      })
    );
  }

  async function handleSubmitMassAction(mode: "reduce" | "restock") {
    const valid = massRows.filter((r) => r.productId > 0 && r.sizeLabel && r.qty > 0);
    if (valid.length === 0) {
      setFeedback({
        type: "err",
        text: "Pilih minimal 1 produk, ukuran, dan jumlah (> 0).",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/stock/mass-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          note: massNote,
          items: valid,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal memperbarui stok." });
        return;
      }

      setMassRows([{ productId: 0, sizeLabel: "", qty: 1 }]);
      setMassNote("");
      await fetchStock();
      setFeedback({
        type: "ok",
        text:
          mode === "reduce"
            ? `${data.updatedCount} varian stok berhasil dikurangi.`
            : `${data.updatedCount} varian stok berhasil ditambahkan.`,
      });
      setTab("catalog");
    } finally {
      setSaving(false);
    }
  }

  function handlePreviewImport() {
    setFeedback(null);
    if (!importText.trim()) {
      setFeedback({
        type: "err",
        text: "Tempel data barang keluar terlebih dahulu.",
      });
      return;
    }
    const parsed = parseOutgoingStockText(importText, products);
    setParsedImport(parsed);
  }

  async function handleApplyImport(mode: "reduce" | "restock" | "opname") {
    if (!parsedImport) return;
    const validRows = parsedImport.filter(
      (r) =>
        r.status === "ok" &&
        r.productId &&
        r.matchedSize &&
        (mode === "opname" ? r.qty >= 0 : r.qty > 0)
    );
    if (validRows.length === 0) {
      setFeedback({
        type: "err",
        text: "Tidak ada baris valid untuk diproses.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const notePrefix =
        mode === "reduce"
          ? "Terjual tgl"
          : mode === "restock"
            ? "Restock tgl"
            : "Opname tgl";
      const defaultNote =
        mode === "reduce"
          ? "Import pengurangan stok"
          : mode === "restock"
            ? "Import penambahan stok"
            : "Import stok opname";

      const items = validRows.map((r) => ({
        productId: r.productId!,
        sizeLabel: r.matchedSize!,
        qty: r.qty,
        note: r.date ? `${notePrefix} ${r.date}` : defaultNote,
      }));

      const res = await fetch("/api/stock/mass-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          note: defaultNote,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal memproses import." });
        return;
      }

      setImportText("");
      setParsedImport(null);
      await fetchStock();
      setFeedback({
        type: "ok",
        text:
          mode === "reduce"
            ? `Import selesai: ${data.updatedCount} varian stok berhasil dikurangi.`
            : mode === "restock"
              ? `Import selesai: ${data.updatedCount} varian stok berhasil ditambahkan.`
              : `Import selesai: ${data.updatedCount} varian stok opname disesuaikan.`,
      });
      setTab("catalog");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitOpname() {
    const items: MassRow[] = [];
    for (const p of products) {
      for (const s of p.sizes) {
        const key = `${p.id}::${s.sizeLabel}`;
        const raw = opnameMap[key];
        if (raw === undefined || raw === "") continue;
        const physical = Math.max(0, Math.round(Number(raw)));
        if (physical !== s.qty) {
          items.push({ productId: p.id, sizeLabel: s.sizeLabel, qty: physical });
        }
      }
    }

    if (items.length === 0) {
      setFeedback({
        type: "err",
        text: "Tidak ada perubahan stok fisik yang dimasukkan.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/stock/mass-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "opname",
          note: opnameNote || "Stok opname massal",
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal menyimpan opname." });
        return;
      }

      setOpnameMap({});
      setOpnameNote("");
      await fetchStock();
      setFeedback({
        type: "ok",
        text: `Stok opname massal selesai: ${data.updatedCount} varian disesuaikan.`,
      });
      setTab("catalog");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Utama (hanya tampil saat bukan di halaman Create/Edit) */}
      {tab !== "create" && tab !== "edit" && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950">
              Management Stok
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Kelola katalog kemeja Alisan, stok per ukuran (13½ s/d 17½), mass update, dan opname.
            </p>
          </div>

          <button
            type="button"
            onClick={startCreatePage}
            className="min-h-[44px] px-4 rounded-lg bg-[#18181B] hover:bg-black active:scale-[0.99] text-white text-sm font-semibold self-start sm:self-auto inline-flex items-center gap-2 cursor-pointer transition-colors"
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
            <span>Tambah Produk</span>
          </button>
        </div>
      )}

      {/* Sub-Navigation Tabs (hanya tampil saat bukan di halaman Create/Edit) */}
      {tab !== "create" && tab !== "edit" && (
        <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
          {[
            { id: "catalog", label: "Daftar Stok" },
            { id: "reduce", label: "Kurangi Stok (Massal)" },
            { id: "opname", label: "Stok Opname (Massal)" },
            { id: "restock", label: "Tambah Stok (Massal)" },
            { id: "history", label: "Riwayat Mutasi" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFeedback(null);
                setParsedImport(null);
                setTab(t.id as typeof tab);
              }}
              className={`min-h-[44px] sm:min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold border cursor-pointer transition-colors ${
                tab === t.id
                  ? "bg-[#18181B] text-white border-[#18181B]"
                  : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50 hover:border-zinc-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <ToastBanner feedback={feedback} onClose={() => setFeedback(null)} />

      {/* ============================================================== */}
      {/* HALAMAN TAMBAH PRODUK BARU (MULTI-PRODUK, SIMPLE CLEAN LAYOUT) */}
      {/* ============================================================== */}
      {tab === "create" && (
        <div className="space-y-5">
          {/* Simple Header ala referensi: tombol panah kiri + judul + subjudul */}
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setTab("catalog")}
              aria-label="Kembali ke Management Stok"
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
                Tambah Produk Baru
              </h1>
              <p className="text-sm text-zinc-500 mt-0.5">
                Tambahkan produk kemeja Alisan baru ke inventaris stok Anda
              </p>
            </div>
          </div>

          {/* Daftar Form Produk */}
          <div className="space-y-5">
            {newProducts.map((draft, idx) => {
              const totalStockForDraft = ALISAN_NUMERIC_SIZES.reduce(
                (sum, label) => sum + (Number(draft.initialQtys[label]) || 0),
                0
              );

              return (
                <div
                  key={draft.tempId}
                  className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5"
                >
                  {newProducts.length > 1 && (
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Produk #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDraft(idx)}
                        className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        Hapus Produk Ini
                      </button>
                    </div>
                  )}

                  {/* Row 1: Nama Produk (Full Width) */}
                  <div>
                    <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                      Nama Produk &amp; Warna <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        updateDraft(idx, { name: e.target.value })
                      }
                      placeholder="Contoh: Kemeja Alisan Polos Lengan Panjang Putih"
                      required
                      className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                    />
                  </div>

                  {/* Row 2: Kode Gudang & SKU */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        Kode Gudang
                      </label>
                      <input
                        type="text"
                        value={draft.warehouseCode}
                        onChange={(e) =>
                          updateDraft(idx, { warehouseCode: e.target.value })
                        }
                        placeholder="Contoh: B1, PUTIH, C6"
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm font-mono text-zinc-900 placeholder:text-zinc-400 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        SKU
                      </label>
                      <input
                        type="text"
                        value={draft.sku}
                        onChange={(e) =>
                          updateDraft(idx, { sku: e.target.value })
                        }
                        placeholder="Contoh: B1-REGLS"
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm font-mono text-zinc-900 placeholder:text-zinc-400 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>
                  </div>

                  {/* Row 3: Model Lengan, Bentuk/Fit, Batas Stok Menipis */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        Model Lengan
                      </label>
                      <ModernSelect
                        value={draft.sleeveType}
                        onChange={(val) => updateDraft(idx, { sleeveType: val })}
                        options={SLEEVE_OPTIONS}
                        ariaLabel="Model Lengan"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        Bentuk / Fit
                      </label>
                      <ModernSelect
                        value={draft.fitType}
                        onChange={(val) => updateDraft(idx, { fitType: val })}
                        options={FIT_OPTIONS}
                        ariaLabel="Bentuk / Fit"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        Batas Peringatan Stok
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draft.minStock}
                        onChange={(e) =>
                          updateDraft(idx, {
                            minStock: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        placeholder="5"
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm tabular-nums text-zinc-900 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>
                  </div>

                  {/* Row 4: Harga Beli & Harga Jual (STD & JMB) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-900">
                          Harga Beli
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(idx, {
                              jumboPurchasePrice: draft.purchasePrice,
                            })
                          }
                          className="text-xs font-medium text-zinc-600 hover:text-zinc-950 hover:underline cursor-pointer"
                        >
                          Samakan Jumbo
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-zinc-600 mb-1">
                            STD (13½–16)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={draft.purchasePrice || ""}
                              onChange={(e) =>
                                updateDraft(idx, {
                                  purchasePrice: Number(e.target.value) || 0,
                                })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-600 mb-1">
                            JMB (16½–17½)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={draft.jumboPurchasePrice || ""}
                              onChange={(e) =>
                                updateDraft(idx, {
                                  jumboPurchasePrice: Number(e.target.value) || 0,
                                })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-900">
                          Harga Jual
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(idx, {
                              jumboPrice: draft.price,
                            })
                          }
                          className="text-xs font-medium text-zinc-600 hover:text-zinc-950 hover:underline cursor-pointer"
                        >
                          Samakan Jumbo
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-zinc-600 mb-1">
                            STD (13½–16)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={draft.price || ""}
                              onChange={(e) =>
                                updateDraft(idx, {
                                  price: Number(e.target.value) || 0,
                                })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-600 mb-1">
                            JMB (16½–17½)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={draft.jumboPrice || ""}
                              onChange={(e) =>
                                updateDraft(idx, {
                                  jumboPrice: Number(e.target.value) || 0,
                                })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Row 5: Stok Awal per Ukuran (Format Alisan: 13½ s/d 17½) */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-medium text-zinc-800">
                        Stok Awal per Ukuran (13½ s/d 17½)
                      </label>
                      <span className="text-xs text-zinc-500 tabular-nums">
                        Total:{" "}
                        <strong className="text-zinc-900">
                          {totalStockForDraft}
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2">
                      {ALISAN_NUMERIC_SIZES.map((label) => (
                        <div
                          key={label}
                          className="rounded-lg border border-zinc-200 p-2 bg-zinc-50/50 text-center space-y-1 focus-within:border-zinc-900 focus-within:bg-white transition-colors"
                        >
                          <span className="block text-xs font-bold text-zinc-800">
                            {label}
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={draft.initialQtys[label] ?? 0}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              updateDraft(idx, {
                                initialQtys: {
                                  ...draft.initialQtys,
                                  [label]: val,
                                },
                              });
                            }}
                            className="w-full min-h-[38px] rounded-md border border-zinc-200 px-1.5 text-sm text-center font-medium tabular-nums bg-white outline-none focus:border-zinc-900"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Footer tombol langsung di bawah card terakhir */}
                  {idx === newProducts.length - 1 && (
                    <div className="pt-4 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={addAnotherDraft}
                        className="min-h-[44px] px-4 rounded-lg border border-dashed border-zinc-300 hover:border-zinc-900 text-zinc-700 hover:text-zinc-950 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>+</span> Tambah Produk Lain
                      </button>

                      <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => setTab("catalog")}
                          className="min-h-[44px] px-5 rounded-lg border border-zinc-200 text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleSaveNewProducts}
                          className="min-h-[44px] px-5 rounded-lg bg-[#18181B] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <svg
                            className="w-4 h-4"
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            aria-hidden="true"
                          >
                            <path
                              d="M15.5 17H4.5A1.5 1.5 0 0 1 3 15.5V4.5A1.5 1.5 0 0 1 4.5 3h8.4L17 7.1v8.4A1.5 1.5 0 0 1 15.5 17z"
                              strokeLinejoin="round"
                            />
                            <path d="M6.5 3v4h6V3M6.5 17v-5h7v5" strokeLinejoin="round" />
                          </svg>
                          <span>
                            {saving
                              ? "Menyimpan..."
                              : newProducts.length > 1
                                ? `Simpan Produk (${newProducts.length})`
                                : "Simpan Produk"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* HALAMAN EDIT PRODUK (SIMPLE CLEAN LAYOUT) */}
      {/* ============================================================== */}
      {tab === "edit" && editingProd && (
        <div className="space-y-5">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingProd(null);
                setTab("catalog");
              }}
              aria-label="Kembali ke Management Stok"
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
                Edit Produk
              </h1>
              <p className="text-sm text-zinc-500 mt-0.5">
                Perbarui data {editingProd.name}
              </p>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                Nama Produk &amp; Warna <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm text-zinc-900 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                  Kode Gudang
                </label>
                <input
                  type="text"
                  value={editWarehouseCode}
                  onChange={(e) => setEditWarehouseCode(e.target.value)}
                  placeholder="Contoh: B1, PUTIH, C6"
                  className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm font-mono text-zinc-900 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                  SKU
                </label>
                <input
                  type="text"
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value)}
                  placeholder="Contoh: B1-REGLS"
                  className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm font-mono text-zinc-900 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                  Model Lengan
                </label>
                <ModernSelect
                  value={editSleeve}
                  onChange={setEditSleeve}
                  options={SLEEVE_OPTIONS}
                  ariaLabel="Model Lengan"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                  Bentuk / Fit
                </label>
                <ModernSelect
                  value={editFit}
                  onChange={setEditFit}
                  options={FIT_OPTIONS}
                  ariaLabel="Bentuk / Fit"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                  Batas Peringatan Stok
                </label>
                <input
                  type="number"
                  min={0}
                  value={editMinStock}
                  onChange={(e) =>
                    setEditMinStock(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-zinc-200 px-3.5 text-sm tabular-nums text-zinc-900 bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900">
                    Harga Beli
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditJumboPurchasePrice(editPurchasePrice)}
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-950 hover:underline cursor-pointer"
                  >
                    Samakan Jumbo
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      STD (13½–16)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={editPurchasePrice}
                        onChange={(e) =>
                          setEditPurchasePrice(Number(e.target.value) || 0)
                        }
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      JMB (16½–17½)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={editJumboPurchasePrice}
                        onChange={(e) =>
                          setEditJumboPurchasePrice(Number(e.target.value) || 0)
                        }
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900">
                    Harga Jual
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditJumboPrice(editPrice)}
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-950 hover:underline cursor-pointer"
                  >
                    Samakan Jumbo
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      STD (13½–16)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={editPrice}
                        onChange={(e) => setEditPrice(Number(e.target.value) || 0)}
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      JMB (16½–17½)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={editJumboPrice}
                        onChange={(e) =>
                          setEditJumboPrice(Number(e.target.value) || 0)
                        }
                        className="w-full min-h-[44px] rounded-lg border border-zinc-200 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditingProd(null);
                  setTab("catalog");
                }}
                className="min-h-[44px] px-5 rounded-lg border border-zinc-200 text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveEditProduct}
                className="min-h-[44px] px-5 rounded-lg bg-[#18181B] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <span>{saving ? "Menyimpan..." : "Simpan Perubahan"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 1: KATALOG STOK */}
      {/* ============================================================== */}
      {tab === "catalog" && (
        <div className="space-y-4">
          {/* Toolbar Search & Filter */}
          <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <svg
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13.5 13.5L17 17" strokeLinecap="round" />
              </svg>
              <label htmlFor="stock-search" className="sr-only">
                Cari produk berdasarkan nama, SKU, atau kode gudang
              </label>
              <input
                id="stock-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari produk berdasarkan nama, SKU, atau kode gudang..."
                className="w-full min-h-[44px] rounded-lg border border-zinc-200 bg-white pl-10 pr-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <svg
                className="w-4 h-4 text-zinc-500 shrink-0 hidden sm:block"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <path
                  d="M3 4.5h14l-5.5 6.2v4.3l-3 1.5v-5.8L3 4.5z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <label htmlFor="stock-status-filter" className="sr-only">
                Filter status stok
              </label>
              <ModernSelect
                id="stock-status-filter"
                value={statusFilter}
                onChange={(val) =>
                  setStatusFilter(
                    val as "all" | "in_stock" | "low_stock" | "out_of_stock"
                  )
                }
                options={STATUS_FILTER_OPTIONS}
                ariaLabel="Filter status stok"
                className="w-full sm:w-44"
              />
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="py-16 text-center space-y-2">
                <div className="inline-block w-5 h-5 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" />
                <p className="text-sm text-zinc-500">
                  Memuat daftar stok kemeja Alisan...
                </p>
              </div>
            ) : loadError ? (
              <div className="py-14 px-4 text-center space-y-3">
                <p className="text-sm font-medium text-rose-700">{loadError}</p>
                <button
                  type="button"
                  onClick={fetchStock}
                  className="min-h-[44px] px-4 rounded-lg bg-[#18181B] hover:bg-black text-white text-sm font-semibold cursor-pointer"
                >
                  Coba Muat Ulang
                </button>
              </div>
            ) : products.length === 0 ? (
              <div className="py-16 px-4 text-center space-y-3">
                <p className="text-sm font-medium text-zinc-800">
                  Belum ada produk terdaftar di katalog stok.
                </p>
                <p className="text-xs text-zinc-500">
                  Tambahkan produk kemeja Alisan pertama Anda beserta stok awal per ukuran.
                </p>
                <button
                  type="button"
                  onClick={startCreatePage}
                  className="min-h-[44px] px-4 rounded-lg bg-[#18181B] hover:bg-black text-white text-sm font-semibold cursor-pointer"
                >
                  + Tambah Produk
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-3">
                <p className="text-sm font-medium text-zinc-800">
                  Tidak ada produk yang cocok dengan pencarian atau filter Anda.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                  className="min-h-[44px] px-4 rounded-lg border border-zinc-300 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Reset Pencarian & Filter
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-zinc-50/90 border-b border-zinc-200 text-xs font-semibold text-zinc-600">
                        <th className="py-3.5 pl-5 pr-3">Kode</th>
                        <th className="py-3.5 px-3">Nama Produk</th>
                        <th className="py-3.5 px-3">SKU</th>
                        <th className="py-3.5 px-3">Stok per Ukuran</th>
                        <th className="py-3.5 px-3 text-right">Total</th>
                        <th className="py-3.5 px-3 text-right">Harga Jual</th>
                        <th className="py-3.5 px-3 text-center">Status</th>
                        <th className="py-3.5 pl-3 pr-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-sm">
                      {filteredProducts.map((p) => {
                        const isOut = p.totalQty === 0;
                        const isLow = p.totalQty > 0 && p.totalQty <= p.minStock;
                        const statusLabel = isOut
                          ? "Habis"
                          : isLow
                            ? "Stok Menipis"
                            : "Tersedia";
                        const statusClass = isOut
                          ? "bg-rose-50 text-rose-700"
                          : isLow
                            ? "bg-amber-50 text-amber-800"
                            : "bg-emerald-50 text-emerald-700";

                        return (
                          <tr
                            key={p.id}
                            className="hover:bg-zinc-50/70 transition-colors"
                          >
                            {/* Kode Gudang */}
                            <td className="py-3.5 pl-5 pr-3 align-middle whitespace-nowrap">
                              <span className="font-mono text-xs font-semibold text-zinc-900">
                                {p.warehouseCode || "-"}
                              </span>
                            </td>

                            {/* Nama Produk */}
                            <td className="py-3.5 px-3 align-middle">
                              <div className="min-w-[180px]">
                                <div className="font-semibold text-zinc-900 leading-snug">
                                  {p.name}
                                </div>
                                <div className="text-xs text-zinc-500 mt-0.5">
                                  {p.sleeveType} · {p.fitType}
                                </div>
                              </div>
                            </td>

                            {/* SKU */}
                            <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                              <span className="font-mono text-xs text-zinc-600">
                                {p.sku || "-"}
                              </span>
                            </td>

                            {/* Stok per Ukuran */}
                            <td className="py-3.5 px-3 align-middle">
                              {(() => {
                                const visibleSizes = getVisibleCatalogSizes(p.sizes);
                                if (visibleSizes.length === 0) {
                                  return <span className="text-xs text-zinc-400">-</span>;
                                }
                                return (
                                  <div className="grid grid-cols-4 gap-1.5 w-[280px]">
                                    {visibleSizes.map((s) => {
                                      const shortLabel = s.sizeLabel
                                        .split("/")[0]
                                        .trim();
                                      return (
                                        <span
                                          key={s.id}
                                          title={`Ukuran ${s.sizeLabel}: ${s.qty} ${p.uom}`}
                                          className={`inline-flex items-center justify-center gap-0.5 h-7 px-1.5 rounded-md border text-xs tabular-nums whitespace-nowrap ${
                                            s.qty === 0
                                              ? "bg-zinc-50 border-zinc-200/70 text-zinc-400"
                                              : s.qty <= 2
                                                ? "bg-amber-50/80 border-amber-200 text-amber-900"
                                                : "bg-white border-zinc-200 text-zinc-800"
                                          }`}
                                        >
                                          <span className="font-bold">
                                            {shortLabel}:
                                          </span>
                                          <span className="font-normal">
                                            {s.qty}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Total Stok */}
                            <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                              <span className="font-semibold text-zinc-900">
                                {p.totalQty}
                              </span>
                            </td>

                            {/* Harga Jual (2 baris STD & JMB dengan styling seragam) */}
                            <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                              <div className="inline-flex flex-col gap-0.5 text-xs font-medium text-zinc-900">
                                <div className="flex items-center justify-between gap-2.5">
                                  <span className="text-zinc-500">STD</span>
                                  <span>{formatRupiah(p.price)}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2.5">
                                  <span className="text-zinc-500">JMB</span>
                                  <span>
                                    {p.jumboPrice > 0
                                      ? formatRupiah(p.jumboPrice)
                                      : "-"}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Status Pill */}
                            <td className="py-3.5 px-3 align-middle text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${statusClass}`}
                              >
                                {statusLabel}
                              </span>
                            </td>

                            {/* Aksi */}
                            <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditPage(p)}
                                  aria-label={`Edit ${p.name}`}
                                  title="Edit produk"
                                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-700 hover:text-black hover:bg-zinc-100 cursor-pointer transition-colors"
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
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p)}
                                  aria-label={`Hapus ${p.name}`}
                                  title="Hapus produk"
                                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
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
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Card List View */}
                <div className="lg:hidden divide-y divide-zinc-200">
                  {filteredProducts.map((p) => {
                    const isOut = p.totalQty === 0;
                    const isLow = p.totalQty > 0 && p.totalQty <= p.minStock;
                    const statusLabel = isOut
                      ? "Habis"
                      : isLow
                        ? "Stok Menipis"
                        : "Tersedia";
                    const statusClass = isOut
                      ? "bg-rose-50 text-rose-700"
                      : isLow
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-700";

                    return (
                      <div key={p.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                              <span className="font-mono font-semibold text-zinc-900">
                                {p.warehouseCode || "-"}
                              </span>
                              {p.sku && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono text-zinc-600">
                                    {p.sku}
                                  </span>
                                </>
                              )}
                            </div>
                            <h3 className="font-semibold text-zinc-900 text-sm leading-snug mt-0.5">
                              {p.name}
                            </h3>
                            <p className="text-xs text-zinc-500 mt-0.5">
                              {p.sleeveType} · {p.fitType}
                            </p>
                          </div>

                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${statusClass}`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3 text-xs bg-zinc-50 rounded-lg px-3 py-2">
                          <div>
                            <span className="text-zinc-500">Total: </span>
                            <strong className="text-zinc-900 tabular-nums">
                              {p.totalQty}
                            </strong>
                          </div>
                          <div className="flex flex-col gap-0.5 text-xs font-medium text-zinc-900 tabular-nums">
                            <div className="flex items-center justify-between gap-2.5">
                              <span className="text-zinc-500">STD</span>
                              <span>{formatRupiah(p.price)}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2.5">
                              <span className="text-zinc-500">JMB</span>
                              <span>
                                {p.jumboPrice > 0
                                  ? formatRupiah(p.jumboPrice)
                                  : "-"}
                              </span>
                            </div>
                          </div>
                        </div>

                        {(() => {
                          const visibleSizes = getVisibleCatalogSizes(p.sizes);
                          if (visibleSizes.length === 0) return null;
                          return (
                            <div className="grid grid-cols-4 gap-1.5">
                              {visibleSizes.map((s) => {
                                const shortLabel = s.sizeLabel
                                  .split("/")[0]
                                  .trim();
                                return (
                                  <span
                                    key={s.id}
                                    className={`inline-flex items-center justify-center gap-0.5 h-7 px-1.5 rounded-md border text-xs tabular-nums whitespace-nowrap ${
                                      s.qty === 0
                                        ? "bg-zinc-50 border-zinc-200/70 text-zinc-400"
                                        : s.qty <= 2
                                          ? "bg-amber-50/80 border-amber-200 text-amber-900"
                                          : "bg-white border-zinc-200 text-zinc-800"
                                    }`}
                                  >
                                    <span className="font-bold">
                                      {shortLabel}:
                                    </span>
                                    <span className="font-normal">{s.qty}</span>
                                  </span>
                                );
                              })}
                            </div>
                          );
                        })()}

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => startEditPage(p)}
                            className="flex-1 min-h-[44px] rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                          >
                            Edit Produk
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p)}
                            className="min-h-[44px] px-4 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2 & 4: MASS REDUCE / MASS RESTOCK */}
      {/* ============================================================== */}
      {(tab === "reduce" || tab === "restock") && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                {tab === "reduce"
                  ? "Kurangi Stok Massal (Barang Keluar)"
                  : "Tambah Stok Massal (Restock)"}
              </h2>
              <p className="text-xs text-gray-500">
                {tab === "reduce"
                  ? "Bisa import dari catatan teks harian atau input baris manual."
                  : "Bisa import dari catatan teks atau input baris manual."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMassInputMode("import")}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border ${
                  massInputMode === "import"
                    ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                    : "bg-white text-gray-700 border-gray-300"
                }`}
              >
                Import Teks
              </button>
              <button
                type="button"
                onClick={() => setMassInputMode("manual")}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border ${
                  massInputMode === "manual"
                    ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                    : "bg-white text-gray-700 border-gray-300"
                }`}
              >
                Input Manual
              </button>
            </div>
          </div>

          {massInputMode === "import" ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                  Tempel Catatan (Format: Tanggal lalu [Kode Gudang], [Ukuran] ([Qty]), dengan atau tanpa strip -)
                </label>
                <textarea
                  rows={8}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setParsedImport(null);
                  }}
                  placeholder={`14/11/2026\nB1, 16 (1)\nPUTIH, 16 (1)\nC6, 15½ (1)\n\n15/11/2026\nABU6, 15½ (1)`}
                  className="w-full rounded-xl border border-gray-300 p-3.5 text-sm font-mono bg-gray-50/50"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePreviewImport}
                  className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-black text-white text-sm font-semibold"
                >
                  Proses & Cek Data
                </button>
                {parsedImport && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportText("");
                      setParsedImport(null);
                    }}
                    className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-medium text-gray-700"
                  >
                    Bersihkan
                  </button>
                )}
              </div>

              {parsedImport && (
                <div className="space-y-3 pt-2 border-t border-gray-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-gray-900">
                      Hasil Pengecekan:{" "}
                      <span className="text-emerald-700">
                        {parsedImport.filter((r) => r.status === "ok").length} valid
                      </span>
                      {parsedImport.some((r) => r.status !== "ok") && (
                        <span className="text-rose-700 ml-2">
                          ({parsedImport.filter((r) => r.status !== "ok").length} perlu diperbaiki)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs sm:text-sm text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
                          <th className="py-2.5 px-3 font-semibold">Tgl</th>
                          <th className="py-2.5 px-3 font-semibold">Kode Gudang</th>
                          <th className="py-2.5 px-3 font-semibold">Produk & Ukuran</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {parsedImport.map((row) => (
                          <tr
                            key={row.lineNo}
                            className={
                              row.status === "ok" ? "bg-white" : "bg-rose-50/50"
                            }
                          >
                            <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                              {row.date || "-"}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-gray-900">
                              {row.warehouseCode || "-"}
                            </td>
                            <td className="py-2.5 px-3">
                              {row.status === "ok" ? (
                                <div>
                                  <span className="font-medium text-gray-900">
                                    {row.productName}
                                  </span>
                                  <span className="block text-xs text-gray-500">
                                    Ukuran: {formatAlisanSizeDisplay(row.matchedSize || "")} (Sisa: {row.currentQty} →{" "}
                                    {tab === "reduce"
                                      ? Math.max(0, (row.currentQty || 0) - row.qty)
                                      : (row.currentQty || 0) + row.qty}
                                    )
                                  </span>
                                </div>
                              ) : (
                                <span className="text-gray-600">
                                  Input: {row.rawLine}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                              {tab === "reduce" ? `-${row.qty}` : `+${row.qty}`}
                            </td>
                            <td className="py-2.5 px-3">
                              {row.status === "ok" ? (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                                  Siap
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-rose-700">
                                  {row.error}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {parsedImport.some((r) => r.status === "ok") && (
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleApplyImport(tab)}
                        className={`min-h-[44px] px-6 rounded-lg disabled:opacity-60 text-white text-sm font-semibold ${
                          tab === "reduce"
                            ? "bg-rose-700 hover:bg-rose-800"
                            : "bg-[#2A2B2D] hover:bg-black"
                        }`}
                      >
                        {saving
                          ? "Memproses..."
                          : tab === "reduce"
                            ? `Terapkan Pengurangan (${parsedImport.filter((r) => r.status === "ok").length} Item)`
                            : `Terapkan Penambahan (${parsedImport.filter((r) => r.status === "ok").length} Item)`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setMassRows((prev) => [
                      ...prev,
                      { productId: 0, sizeLabel: "", qty: 1 },
                    ])
                  }
                  className="min-h-[44px] px-3.5 rounded-lg border border-[#2A2B2D] text-xs font-semibold text-[#2A2B2D] hover:bg-[#2A2B2D]/5"
                >
                  + Tambah Baris
                </button>
              </div>

              <div className="space-y-3">
                {massRows.map((row, idx) => {
                  const selectedProd = products.find((p) => p.id === row.productId);
                  const sizeChoices =
                    selectedProd && selectedProd.sizes.length > 0
                      ? selectedProd.sizes
                      : ALISAN_NUMERIC_SIZES.map((label) => ({
                          sizeLabel: label,
                          qty: 0,
                        }));

                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-3.5 rounded-xl border border-gray-200 bg-gray-50/70"
                    >
                      <div className="md:col-span-5">
                        <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                          Nama Produk
                        </label>
                        <ModernSelect
                          value={row.productId ? String(row.productId) : ""}
                          onChange={(val) =>
                            updateMassRow(idx, {
                              productId: Number(val) || 0,
                            })
                          }
                          placeholder="- Pilih Produk -"
                          options={products.map((p) => ({
                            value: String(p.id),
                            label: `${p.warehouseCode ? `[${p.warehouseCode}] ` : ""}${p.sku ? `${p.sku} - ` : ""}${p.name}`,
                          }))}
                          ariaLabel="Nama Produk"
                        />
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                          Ukuran
                        </label>
                        <ModernSelect
                          value={row.sizeLabel}
                          onChange={(val) =>
                            updateMassRow(idx, { sizeLabel: val })
                          }
                          disabled={!row.productId}
                          placeholder="- Pilih Ukuran -"
                          options={sizeChoices.map((s) => ({
                            value: s.sizeLabel,
                            label: `${formatAlisanSizeDisplay(s.sizeLabel)} (Sisa: ${s.qty})`,
                          }))}
                          ariaLabel="Ukuran"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                          Jumlah
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={row.qty}
                          onChange={(e) =>
                            updateMassRow(idx, {
                              qty: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                        />
                      </div>

                      <div className="md:col-span-1 flex justify-end">
                        {massRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setMassRows((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="min-h-[44px] px-3 rounded-lg text-rose-600 hover:bg-rose-50 text-sm font-bold"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Catatan Mutasi
                </label>
                <input
                  type="text"
                  value={massNote}
                  onChange={(e) => setMassNote(e.target.value)}
                  placeholder={
                    tab === "reduce"
                      ? "Contoh: Penjualan offline toko"
                      : "Contoh: Restock dari gudang pusat"
                  }
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmitMassAction(tab)}
                  className={`min-h-[44px] px-6 rounded-lg disabled:opacity-60 text-white text-sm font-semibold ${
                    tab === "reduce"
                      ? "bg-rose-700 hover:bg-rose-800"
                      : "bg-[#2A2B2D] hover:bg-black"
                  }`}
                >
                  {saving
                    ? "Menyimpan..."
                    : tab === "reduce"
                      ? "Simpan Pengurangan Stok"
                      : "Simpan Penambahan Stok"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: STOK OPNAME MASSAL */}
      {/* ============================================================== */}
      {tab === "opname" && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Stok Opname Massal
              </h2>
              <p className="text-xs text-gray-500">
                Sesuaikan stok sistem dengan stok fisik nyata di toko/gudang.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMassInputMode("import")}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border ${
                  massInputMode === "import"
                    ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                    : "bg-white text-gray-700 border-gray-300"
                }`}
              >
                Import Teks
              </button>
              <button
                type="button"
                onClick={() => setMassInputMode("manual")}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border ${
                  massInputMode === "manual"
                    ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                    : "bg-white text-gray-700 border-gray-300"
                }`}
              >
                Input Manual
              </button>
            </div>
          </div>

          {massInputMode === "import" ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                  Tempel Catatan Stok Fisik (Bisa langsung tanpa strip atau dengan strip &quot;-&quot;)
                </label>
                <textarea
                  rows={8}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setParsedImport(null);
                  }}
                  placeholder={`14/11/2026\nB1, 16 (1)\nPUTIH, 16 (1)\nB2, 16 (1)\nC6, 15½ (1)\n\n# Format dengan strip juga tetap terbaca:\n28/11/2026\n- B1, 16 (5)\n- PUTIH, 15½ (12)\n- C6, 15 (0)`}
                  className="w-full rounded-xl border border-gray-300 p-3.5 text-sm font-mono bg-gray-50/50"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePreviewImport}
                  className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-black text-white text-sm font-semibold"
                >
                  Proses & Cek Data
                </button>
                {parsedImport && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportText("");
                      setParsedImport(null);
                    }}
                    className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-medium text-gray-700"
                  >
                    Bersihkan
                  </button>
                )}
              </div>

              {parsedImport && (
                <div className="space-y-3 pt-2 border-t border-gray-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-gray-900">
                      Hasil Pengecekan:{" "}
                      <span className="text-emerald-700">
                        {parsedImport.filter((r) => r.status === "ok").length} valid
                      </span>
                      {parsedImport.some((r) => r.status !== "ok") && (
                        <span className="text-rose-700 ml-2">
                          ({parsedImport.filter((r) => r.status !== "ok").length} perlu diperbaiki)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs sm:text-sm text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
                          <th className="py-2.5 px-3 font-semibold">Tgl</th>
                          <th className="py-2.5 px-3 font-semibold">Kode Gudang</th>
                          <th className="py-2.5 px-3 font-semibold">Produk & Ukuran</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Stok Fisik Baru</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {parsedImport.map((row) => (
                          <tr
                            key={row.lineNo}
                            className={
                              row.status === "ok" ? "bg-white" : "bg-rose-50/50"
                            }
                          >
                            <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                              {row.date || "-"}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-gray-900">
                              {row.warehouseCode || "-"}
                            </td>
                            <td className="py-2.5 px-3">
                              {row.status === "ok" ? (
                                <div>
                                  <span className="font-medium text-gray-900">
                                    {row.productName}
                                  </span>
                                  <span className="block text-xs text-gray-500">
                                    Ukuran: {formatAlisanSizeDisplay(row.matchedSize || "")} (Stok sistem saat ini: {row.currentQty})
                                  </span>
                                </div>
                              ) : (
                                <span className="text-gray-600">
                                  Input: {row.rawLine}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                              {row.qty}
                            </td>
                            <td className="py-2.5 px-3">
                              {row.status === "ok" ? (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                                  Siap disesuaikan
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-rose-700">
                                  {row.error}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {parsedImport.some((r) => r.status === "ok") && (
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleApplyImport("opname")}
                        className="min-h-[44px] px-6 rounded-lg bg-[#2A2B2D] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold"
                      >
                        {saving
                          ? "Memproses..."
                          : `Terapkan Stok Opname (${parsedImport.filter((r) => r.status === "ok").length} Item)`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Catatan Opname
                </label>
                <input
                  type="text"
                  value={opnameNote}
                  onChange={(e) => setOpnameNote(e.target.value)}
                  placeholder="Contoh: Stok opname akhir bulan November"
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                />
              </div>

              {products.length === 0 ? (
                <div className="py-10 text-center text-sm text-gray-500">
                  Belum ada produk untuk dilakukan opname.
                </div>
              ) : (
                <div className="space-y-4">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        {p.warehouseCode && (
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#2A2B2D]/10 text-[#2A2B2D]">
                            Gudang: {p.warehouseCode}
                          </span>
                        )}
                        <span className="font-bold text-gray-900 text-sm">
                          {p.name}
                        </span>
                        {p.sku && (
                          <span className="text-xs font-mono text-gray-500">
                            ({p.sku})
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2">
                        {p.sizes.map((s) => {
                          const key = `${p.id}::${s.sizeLabel}`;
                          const val = opnameMap[key] ?? "";
                          const hasInput = val !== "";
                          const diff = hasInput ? Number(val) - s.qty : 0;

                          return (
                            <div
                              key={s.id}
                              className="rounded-lg border border-gray-200 p-2 bg-white space-y-1"
                            >
                              <div className="text-[11px] font-semibold text-gray-700 text-center">
                                {formatAlisanSizeDisplay(s.sizeLabel)}
                              </div>
                              <div className="text-[10px] text-gray-400 text-center">
                                Sistem: {s.qty}
                              </div>
                              <input
                                type="number"
                                min={0}
                                value={val}
                                onChange={(e) =>
                                  setOpnameMap((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder={String(s.qty)}
                                className="w-full min-h-[38px] rounded border border-gray-300 px-2 text-sm bg-white tabular-nums text-center"
                              />
                              {hasInput && diff !== 0 && (
                                <div
                                  className={`text-[11px] font-semibold text-center tabular-nums ${
                                    diff > 0 ? "text-emerald-700" : "text-rose-700"
                                  }`}
                                >
                                  {diff > 0 ? `+${diff}` : diff}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmitOpname}
                  className="min-h-[44px] px-6 rounded-lg bg-[#2A2B2D] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {saving ? "Menyimpan Opname..." : "Simpan Hasil Opname Massal"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: RIWAYAT MUTASI */}
      {/* ============================================================== */}
      {tab === "history" && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5">
          {mutations.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-500">
              Belum ada riwayat mutasi stok.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                    <th className="py-3 pr-3 font-semibold">Tanggal</th>
                    <th className="py-3 px-3 font-semibold">Produk & Ukuran</th>
                    <th className="py-3 px-3 font-semibold">Jenis</th>
                    <th className="py-3 px-3 font-semibold text-right">Perubahan</th>
                    <th className="py-3 px-3 font-semibold text-right">Akhir</th>
                    <th className="py-3 pl-3 font-semibold">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {mutations.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 pr-3 text-xs text-gray-500 whitespace-nowrap">
                        {formatDateID(String(m.createdAt).slice(0, 10))}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-gray-900">
                          {m.productName || "-"}
                        </div>
                        <div className="text-xs text-gray-500">
                          Ukuran: {formatAlisanSizeDisplay(m.sizeLabel)} · Oleh: {m.createdBy}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded ${
                            m.type === "in"
                              ? "bg-emerald-50 text-emerald-800"
                              : m.type === "out"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {m.type === "in"
                            ? "Masuk"
                            : m.type === "out"
                              ? "Keluar"
                              : "Opname"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold tabular-nums">
                        {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange}
                      </td>
                      <td className="py-3 px-3 text-right font-bold tabular-nums">
                        {m.qtyAfter}
                      </td>
                      <td className="py-3 pl-3 text-xs text-gray-600">
                        {m.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
