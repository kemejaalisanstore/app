"use client";

import { useEffect, useMemo, useState } from "react";
import { getSizesByMode, type SizeFormatMode } from "@/lib/alisan-sizes";
import { formatDateID, formatRupiah } from "@/lib/format";
import { parseOutgoingStockText, type ParsedImportRow } from "./import-parser";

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
  sizeMode: SizeFormatMode;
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
    sizeMode: "paired",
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
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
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
    try {
      const res = await fetch("/api/stock");
      if (res.ok) {
        const d = await res.json();
        setProducts(d.data || []);
        setMutations(d.mutations || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/stock")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) {
          setProducts(d.data || []);
          setMutations(d.mutations || []);
        }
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
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.warehouseCode.toLowerCase().includes(q)
    );
  }, [products, search]);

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
      newDraft.sizeMode = last.sizeMode;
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
        const sizeLabels = getSizesByMode(p.sizeMode);
        const sizesPayload = sizeLabels.map((label) => ({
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
          next.sizeLabel = prod?.sizes[0]?.sizeLabel || getSizesByMode("paired")[0];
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
      {/* Header Utama */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
            Management Stok Kemeja Alisan
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Kelola SKU, stok per ukuran (14 s/d 17½ atau XS s/d 4XL), mass update, dan opname.
          </p>
        </div>

        {tab !== "create" && tab !== "edit" && (
          <button
            type="button"
            onClick={startCreatePage}
            className="min-h-[44px] px-4 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-sm font-semibold self-start sm:self-auto flex items-center gap-1.5"
          >
            <span>+</span> Tambah Produk Baru
          </button>
        )}
      </div>

      {/* Sub-Navigation Tabs (hanya tampil saat bukan di halaman Create/Edit) */}
      {tab !== "create" && tab !== "edit" && (
        <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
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
              className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors ${
                tab === t.id
                  ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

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

      {/* ============================================================== */}
      {/* HALAMAN TAMBAH PRODUK BARU (MULTI-PRODUK, NON-POPUP) */}
      {/* ============================================================== */}
      {tab === "create" && (
        <div className="space-y-6">
          {/* Bar Navigasi Kembali */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-gray-200 rounded-xl p-4">
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab("catalog")}
                  className="min-h-[38px] px-3 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-1"
                >
                  ← Kembali ke Stok
                </button>
                <h2 className="text-lg font-bold text-gray-900">
                  Tambah Produk Baru
                </h2>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Anda dapat menambahkan beberapa produk kemeja Alisan sekaligus dalam satu formulir.
              </p>
            </div>

            <div className="text-xs font-medium text-gray-600 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
              Total Draft: <strong className="text-[#2A2B2D]">{newProducts.length} Produk</strong>
            </div>
          </div>

          {/* Tips Info Kode Gudang */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <span>💡</span> Tips Pengisian Produk & Kode Gudang:
            </p>
            <p className="text-blue-800 leading-relaxed">
              <strong>Kode Gudang</strong> (misal: <code>B1</code>, <code>PUTIH</code>, <code>C6</code>) adalah kode ringkas internal untuk mempermudah catatan barang keluar/masuk dan hutang supplier. Kode ini <strong>tidak akan dicetak pada invoice pembeli</strong>.
            </p>
          </div>

          {/* Daftar Form Produk */}
          <div className="space-y-6">
            {newProducts.map((draft, idx) => {
              const sizesList = getSizesByMode(draft.sizeMode);
              const totalStockForDraft = sizesList.reduce(
                (sum, label) => sum + (Number(draft.initialQtys[label]) || 0),
                0
              );

              return (
                <div
                  key={draft.tempId}
                  className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
                >
                  {/* Card Header Produk */}
                  <div className="bg-gray-50/90 border-b border-gray-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-bold tracking-wide uppercase bg-[#2A2B2D] text-white">
                        Produk #{idx + 1}
                      </span>
                      <div>
                        <h3 className="font-bold text-gray-900 text-sm sm:text-base">
                          {draft.name || "Draft Kemeja Baru"}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 mt-0.5">
                          {draft.warehouseCode && (
                            <span className="font-mono font-semibold text-gray-700">
                              Kode Gudang: {draft.warehouseCode}
                            </span>
                          )}
                          <span>·</span>
                          <span>{draft.sleeveType}</span>
                          <span>·</span>
                          <span>{draft.fitType}</span>
                        </div>
                      </div>
                    </div>

                    {newProducts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDraft(idx)}
                        className="min-h-[36px] px-3 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-1"
                        title="Hapus form produk ini"
                      >
                        ✕ Hapus Produk Ini
                      </button>
                    )}
                  </div>

                  {/* Card Content Produk */}
                  <div className="p-5 sm:p-6 space-y-6">
                    {/* SEKSI 1: IDENTITAS PRODUK */}
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#2A2B2D]" />
                        Informasi Utama Kemeja
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Kode Gudang
                          </label>
                          <input
                            type="text"
                            value={draft.warehouseCode}
                            onChange={(e) =>
                              updateDraft(idx, { warehouseCode: e.target.value })
                            }
                            placeholder="Contoh: B1, PUTIH, C6"
                            className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm font-mono bg-white focus:border-[#2A2B2D] focus:ring-1 focus:ring-[#2A2B2D]"
                          />
                          <p className="text-[11px] text-gray-500 mt-1">
                            Kode cepat keluar/masuk stok.
                          </p>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Nama Produk & Warna <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            value={draft.name}
                            onChange={(e) =>
                              updateDraft(idx, { name: e.target.value })
                            }
                            placeholder="Contoh: Alisan Polos Putih Reguler"
                            required
                            className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm bg-white focus:border-[#2A2B2D] focus:ring-1 focus:ring-[#2A2B2D]"
                          />
                          <p className="text-[11px] text-gray-500 mt-1">
                            Nama resmi produk kemeja yang akan tampil di katalog & invoice.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Kode SKU
                          </label>
                          <input
                            type="text"
                            value={draft.sku}
                            onChange={(e) =>
                              updateDraft(idx, { sku: e.target.value })
                            }
                            placeholder="Contoh: AL-PLP-PT"
                            className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm font-mono bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Model Lengan
                          </label>
                          <select
                            value={draft.sleeveType}
                            onChange={(e) =>
                              updateDraft(idx, { sleeveType: e.target.value })
                            }
                            className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                          >
                            <option value="Lengan Panjang">Lengan Panjang</option>
                            <option value="Lengan Pendek">Lengan Pendek</option>
                            <option value="Lainnya">Lainnya</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Bentuk / Fit
                          </label>
                          <select
                            value={draft.fitType}
                            onChange={(e) =>
                              updateDraft(idx, { fitType: e.target.value })
                            }
                            className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                          >
                            <option value="Reguler">Reguler</option>
                            <option value="Slim Fit">Slim Fit</option>
                            <option value="Lainnya">Lainnya</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Batas Peringatan Stok
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              value={draft.minStock}
                              onChange={(e) =>
                                updateDraft(idx, {
                                  minStock: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                            />
                            <span className="text-xs text-gray-500 font-medium">Pcs</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SEKSI 2: STRUKTUR HARGA (DIKELOMPOKKAN BY HARGA BELI & HARGA JUAL) */}
                    <div className="pt-2 border-t border-gray-100">
                      <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        Struktur Harga Kemeja
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Box 1: HARGA BELI */}
                        <div className="rounded-xl border border-blue-200/80 bg-blue-50/30 p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-xs font-bold text-[#2A2B2D] block">
                                Harga Beli
                              </span>
                              <span className="text-[11px] text-gray-500">
                                Biaya beli dari supplier
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                updateDraft(idx, {
                                  jumboPurchasePrice: draft.purchasePrice,
                                });
                              }}
                              className="text-xs font-semibold text-[#2A2B2D] hover:underline"
                            >
                              Samakan Jumbo
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Ukuran Standard
                              </label>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-xs text-gray-400 font-medium">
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
                                  className="w-full min-h-[44px] rounded-lg border border-gray-300 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-[#2A2B2D]"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Ukuran Jumbo
                              </label>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-xs text-gray-400 font-medium">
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
                                  className="w-full min-h-[44px] rounded-lg border border-gray-300 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-[#2A2B2D]"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Box 2: HARGA JUAL */}
                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-xs font-bold text-emerald-900 block">
                                Harga Jual
                              </span>
                              <span className="text-[11px] text-gray-500">
                                Harga penjualan ke customer
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                updateDraft(idx, {
                                  jumboPrice: draft.price,
                                });
                              }}
                              className="text-xs font-semibold text-emerald-800 hover:underline"
                            >
                              Samakan Jumbo
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Ukuran Standard
                              </label>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-xs text-gray-400 font-medium">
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
                                  className="w-full min-h-[44px] rounded-lg border border-gray-300 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-emerald-600"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Ukuran Jumbo
                              </label>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-xs text-gray-400 font-medium">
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
                                  className="w-full min-h-[44px] rounded-lg border border-gray-300 pl-9 pr-3 text-sm tabular-nums bg-white focus:border-emerald-600"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SEKSI 3: STOK AWAL PER UKURAN */}
                    <div className="pt-2 border-t border-gray-100 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-600" />
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                            Stok Awal per Ukuran
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="text-xs text-gray-500 font-medium">
                            Format Ukuran:
                          </label>
                          <select
                            value={draft.sizeMode}
                            onChange={(e) =>
                              updateDraft(idx, {
                                sizeMode: e.target.value as SizeFormatMode,
                              })
                            }
                            className="min-h-[36px] rounded-lg border border-gray-300 px-2.5 text-xs font-medium bg-white"
                          >
                            <option value="paired">
                              Gabungan (14 / XS s/d 17½ / 4XL)
                            </option>
                            <option value="numeric">
                              Angka Alisan (14, 14½ ... 17½)
                            </option>
                            <option value="letter">
                              Huruf (XS, S, M, L, XL ... 4XL)
                            </option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2.5">
                        {sizesList.map((label) => (
                          <div
                            key={label}
                            className="rounded-xl border border-gray-200 p-2.5 bg-gray-50/70 text-center space-y-1.5 focus-within:border-[#2A2B2D] focus-within:bg-white"
                          >
                            <span className="block text-xs font-bold text-gray-800">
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
                              className="w-full min-h-[38px] rounded-lg border border-gray-300 px-2 text-sm text-center font-bold tabular-nums bg-white"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-end text-xs text-gray-600 font-medium pt-1">
                        Total Stok Awal Produk Ini:{" "}
                        <strong className="text-[#2A2B2D] ml-1 tabular-nums">
                          {totalStockForDraft} {draft.uom}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tombol Tambahkan Produk Lain di Bawah Produk 1/Terakhir */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={addAnotherDraft}
              className="min-h-[48px] px-6 rounded-xl border-2 border-dashed border-[#2A2B2D]/40 hover:border-[#2A2B2D] text-[#2A2B2D] hover:bg-[#2A2B2D]/5 text-sm font-bold flex items-center gap-2 transition-colors"
            >
              <span className="text-base font-bold">+</span> Tambahkan Produk Lain
            </button>
          </div>

          {/* Action Bar Bawah (Sticky Simpan Semua) */}
          <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-sm border border-gray-200 rounded-2xl p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-gray-600">
              Menyiapkan <strong className="text-gray-900">{newProducts.length} produk</strong> untuk disimpan ke katalog stok.
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setTab("catalog")}
                className="min-h-[44px] px-5 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveNewProducts}
                className="min-h-[44px] px-6 rounded-xl bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#2A2B2D]/20"
              >
                {saving
                  ? "Menyimpan Produk..."
                  : `Simpan Semua Produk (${newProducts.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* HALAMAN EDIT PRODUK (NON-POPUP) */}
      {/* ============================================================== */}
      {tab === "edit" && editingProd && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-6 space-y-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProd(null);
                    setTab("catalog");
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  ← Kembali
                </button>
                <h2 className="text-lg font-bold text-gray-900">
                  Edit Data Produk: {editingProd.name}
                </h2>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Perbarui identitas kemeja, kode gudang, harga standar dan jumbo.
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {/* Bagian 1: Identitas */}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#2A2B2D]" />
                Informasi Utama Kemeja
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Kode Gudang
                  </label>
                  <input
                    type="text"
                    value={editWarehouseCode}
                    onChange={(e) => setEditWarehouseCode(e.target.value)}
                    placeholder="B1 / PUTIH / C6"
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm font-mono bg-white"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Kode acuan stok internal (tidak tampil di invoice).
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nama Produk & Warna <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    SKU / Barcode
                  </label>
                  <input
                    type="text"
                    value={editSku}
                    onChange={(e) => setEditSku(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm font-mono bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Model Lengan
                  </label>
                  <select
                    value={editSleeve}
                    onChange={(e) => setEditSleeve(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                  >
                    <option value="Lengan Panjang">Lengan Panjang</option>
                    <option value="Lengan Pendek">Lengan Pendek</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Bentuk / Fit
                  </label>
                  <select
                    value={editFit}
                    onChange={(e) => setEditFit(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                  >
                    <option value="Reguler">Reguler</option>
                    <option value="Slim Fit">Slim Fit</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Batas Peringatan Stok
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={editMinStock}
                      onChange={(e) =>
                        setEditMinStock(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                    />
                    <span className="text-xs text-gray-500 font-medium">Pcs</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bagian 2: Skema Harga (Dikelompokkan by Harga Beli & Harga Jual) */}
            <div className="pt-2 border-t border-gray-100">
              <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                Struktur Harga Kemeja
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Box 1: HARGA BELI */}
                <div className="rounded-xl border border-blue-200/80 bg-blue-50/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#2A2B2D] block">
                        Harga Beli
                      </span>
                      <span className="text-[11px] text-gray-500">
                        Biaya beli dari supplier
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditJumboPurchasePrice(editPurchasePrice)}
                      className="text-xs font-semibold text-[#2A2B2D] hover:underline"
                    >
                      Samakan Jumbo
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Ukuran Standard
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editPurchasePrice}
                        onChange={(e) =>
                          setEditPurchasePrice(Number(e.target.value) || 0)
                        }
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Ukuran Jumbo
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editJumboPurchasePrice}
                        onChange={(e) =>
                          setEditJumboPurchasePrice(Number(e.target.value) || 0)
                        }
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Box 2: HARGA JUAL */}
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-emerald-900 block">
                        Harga Jual
                      </span>
                      <span className="text-[11px] text-gray-500">
                        Harga penjualan ke customer
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditJumboPrice(editPrice)}
                      className="text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      Samakan Jumbo
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Ukuran Standard
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editPrice}
                        onChange={(e) => setEditPrice(Number(e.target.value) || 0)}
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Ukuran Jumbo
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editJumboPrice}
                        onChange={(e) =>
                          setEditJumboPrice(Number(e.target.value) || 0)
                        }
                        className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingProd(null);
                setTab("catalog");
              }}
              className="min-h-[44px] px-5 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveEditProduct}
              className="min-h-[44px] px-6 rounded-xl bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#2A2B2D]/20"
            >
              {saving ? "Menyimpan Perubahan..." : "Simpan Perubahan Produk"}
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 1: KATALOG STOK */}
      {/* ============================================================== */}
      {tab === "catalog" && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 space-y-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari SKU, kode gudang, atau nama kemeja Alisan..."
            className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm"
          />

          {loading ? (
            <div className="py-12 text-center text-sm text-gray-500">
              Memuat data stok...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500">
              Belum ada produk terdaftar. Klik &quot;+ Tambah Produk Baru&quot; untuk memulai.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProducts.map((p) => {
                const isLow = p.totalQty <= p.minStock;
                return (
                  <div
                    key={p.id}
                    className="border border-gray-200 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          {p.warehouseCode && (
                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#2A2B2D]/10 text-[#2A2B2D]">
                              Gudang: {p.warehouseCode}
                            </span>
                          )}
                          {p.sku && (
                            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                              {p.sku}
                            </span>
                          )}
                          <h3 className="font-bold text-gray-900">{p.name}</h3>
                          {isLow && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              Stok Menipis
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {p.sleeveType} · {p.fitType} · Standar (14–16):{" "}
                          <strong className="text-gray-800 tabular-nums">
                            {formatRupiah(p.purchasePrice || 0)}
                          </strong>{" "}
                          /{" "}
                          <strong className="text-gray-800 tabular-nums">
                            {formatRupiah(p.price)}
                          </strong>
                          {(p.jumboPrice > 0 || p.jumboPurchasePrice > 0) && (
                            <>
                              {" "}· Jumbo (16½–17½):{" "}
                              <strong className="text-gray-800 tabular-nums">
                                {formatRupiah(p.jumboPurchasePrice || 0)}
                              </strong>{" "}
                              /{" "}
                              <strong className="text-gray-800 tabular-nums">
                                {formatRupiah(p.jumboPrice || 0)}
                              </strong>
                            </>
                          )}{" "}
                          · Total:{" "}
                          <strong className="text-[#2A2B2D] tabular-nums">
                            {p.totalQty} {p.uom}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditPage(p)}
                          className="min-h-[38px] px-3 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p)}
                          className="min-h-[38px] px-3 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    {/* Grid Ukuran & Qty */}
                    {p.sizes.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2 pt-2 border-t border-gray-100">
                        {p.sizes.map((s) => (
                          <div
                            key={s.id}
                            className={`rounded-lg border px-2.5 py-2 text-center ${
                              s.qty === 0
                                ? "bg-gray-50 border-gray-200 text-gray-400"
                                : s.qty <= 2
                                  ? "bg-amber-50/60 border-amber-200 text-amber-900"
                                  : "bg-white border-gray-200 text-gray-900"
                            }`}
                          >
                            <div className="text-[11px] font-semibold">
                              {s.sizeLabel}
                            </div>
                            <div className="text-sm font-bold tabular-nums mt-0.5">
                              {s.qty}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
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
                  className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-sm font-semibold"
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
                                    Ukuran: {row.matchedSize} (Sisa: {row.currentQty} →{" "}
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
                            : "bg-[#2A2B2D] hover:bg-[#162C48]"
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
                      : getSizesByMode("paired").map((label) => ({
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
                        <select
                          value={row.productId || ""}
                          onChange={(e) =>
                            updateMassRow(idx, {
                              productId: Number(e.target.value),
                            })
                          }
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                        >
                          <option value="">- Pilih Produk -</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.warehouseCode ? `[${p.warehouseCode}] ` : ""}
                              {p.sku ? `${p.sku} - ` : ""}
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                          Ukuran
                        </label>
                        <select
                          value={row.sizeLabel}
                          onChange={(e) =>
                            updateMassRow(idx, { sizeLabel: e.target.value })
                          }
                          disabled={!row.productId}
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white disabled:bg-gray-100"
                        >
                          <option value="">- Pilih Ukuran -</option>
                          {sizeChoices.map((s) => (
                            <option key={s.sizeLabel} value={s.sizeLabel}>
                              {s.sizeLabel} (Sisa: {s.qty})
                            </option>
                          ))}
                        </select>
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
                      : "bg-[#2A2B2D] hover:bg-[#162C48]"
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
                  className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-sm font-semibold"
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
                                    Ukuran: {row.matchedSize} (Stok sistem saat ini: {row.currentQty})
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
                        className="min-h-[44px] px-6 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-semibold"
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

                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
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
                                {s.sizeLabel}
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
                  className="min-h-[44px] px-6 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-semibold"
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
                          Ukuran: {m.sizeLabel} · Oleh: {m.createdBy}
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
