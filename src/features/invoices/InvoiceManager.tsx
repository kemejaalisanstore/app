"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ModernSelect } from "@/components/ModernSelect";
import { ToastBanner } from "@/components/ToastBanner";
import type { InvoiceItem } from "@/db/schema";
import {
  ALISAN_SIZE_OPTIONS,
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
import { downloadInvoicePdf, type PdfStoreSettings } from "./pdf-generator";
import { sanitizeRichHtml } from "@/lib/sanitize-html";

interface InvoiceRecord {
  id: number;
  invoiceNo: string;
  date: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  itemsJson: InvoiceItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  globalDiscount: number;
  shippingMethod: string;
  shippingCost: number;
  insuranceFee: number;
  customFeeLabel: string;
  customFeeAmount: number;
  grandTotal: number;
  dp: number;
  cashback: number;
  sisa: number;
  status: "Baru" | "DP" | "Lunas" | "Dikirim" | "Batal";
  createdBy: string;
}

interface ProductOption {
  id: number;
  sku: string;
  warehouseCode?: string;
  name: string;
  uom: string;
  price: number;
  jumboPrice: number;
}

const INVOICE_STATUSES: InvoiceRecord["status"][] = [
  "Baru",
  "DP",
  "Lunas",
  "Dikirim",
  "Batal",
];

const STATUS_BADGE: Record<InvoiceRecord["status"], string> = {
  Baru: "bg-slate-100 text-slate-700 border-slate-200",
  DP: "bg-amber-50 text-amber-800 border-amber-200",
  Lunas: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Dikirim: "bg-sky-50 text-sky-800 border-sky-200",
  Batal: "bg-rose-50 text-rose-700 border-rose-200",
};

function emptyItem(): InvoiceItem {
  return {
    sku: "",
    name: "",
    size: "",
    qty: 1,
    uom: "Pcs",
    price: 0,
    discountType: "percent",
    discPrc: 0,
    offerPrice: 0,
    taxPrc: 0,
    total: 0,
  };
}

function calcItemTotal(item: InvoiceItem): {
  base: number;
  disc: number;
  tax: number;
  total: number;
} {
  const isOffer =
    item.discountType === "offer_price" &&
    item.offerPrice !== undefined &&
    item.offerPrice > 0;

  // Jika pakai harga penawaran: harga satuan di invoice langsung mengikut harga penawaran
  // dan tidak dianggap sebagai diskon potongan di bawah subtotal.
  const unitPrice = isOffer ? item.offerPrice! : item.price;
  const base = item.qty * unitPrice;

  let disc = 0;
  if (!isOffer && item.discPrc > 0) {
    disc = base * (item.discPrc / 100);
  }

  const afterDisc = Math.max(0, base - disc);
  const tax = afterDisc * ((item.taxPrc || 0) / 100);
  return { base, disc, tax, total: Math.round(afterDisc + tax) };
}

/**
 * Dropdown produk interaktif yang bisa diketik untuk mencari existing master produk
 * (mencakup pencarian nama kemeja, kode gudang, atau SKU).
 */
function SearchableProductCombobox({
  products,
  value,
  onSelectProduct,
  onTextChange,
}: {
  products: ProductOption[];
  value: string;
  onSelectProduct: (p: ProductOption) => void;
  onTextChange: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 30);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.warehouseCode && p.warehouseCode.toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [products, query]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <input
          type="text"
          value={open ? query : value}
          onFocus={() => {
            setQuery("");
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            onTextChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Cari nama kemeja / kode gudang / SKU..."
          className="w-full min-h-[44px] rounded-lg border border-gray-300 pl-3 pr-8 text-sm bg-white focus:border-[#2A2B2D] focus:ring-1 focus:ring-[#2A2B2D]"
        />
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setOpen((prev) => !prev);
          }}
          className="absolute right-2.5 top-3 text-gray-400 hover:text-gray-600"
          title="Buka pilihan produk"
        >
          ▾
        </button>
      </div>

      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl p-1 divide-y divide-gray-100">
          <div className="px-3 py-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider bg-gray-50/80 rounded-t-lg">
            {products.length} Produk Terdaftar di Stok
          </div>

          {filtered.length === 0 ? (
            <div className="p-3 text-center text-xs text-gray-500">
              Tidak ada produk yang cocok dengan &quot;{query}&quot;. Anda tetap bisa mengetik nama produk bebas.
            </div>
          ) : (
            filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelectProduct(p);
                  setOpen(false);
                }}
                className="w-full text-left p-2.5 hover:bg-blue-50/70 rounded-lg text-xs space-y-0.5 transition-colors"
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  {p.warehouseCode && (
                    <span className="font-mono font-bold px-1.5 py-0.5 bg-[#2A2B2D]/10 text-[#2A2B2D] rounded text-[10px]">
                      Gudang: {p.warehouseCode}
                    </span>
                  )}
                  {p.sku && (
                    <span className="font-mono text-gray-500 text-[10px]">
                      {p.sku}
                    </span>
                  )}
                  <span className="font-semibold text-gray-900 text-xs">
                    {p.name}
                  </span>
                </div>
                <div className="text-[11px] text-gray-500">
                  Harga Std: <span className="text-gray-800 font-medium">{formatRupiah(p.price)}</span>
                  {p.jumboPrice > 0 && (
                    <> · Jumbo: <span className="text-gray-800 font-medium">{formatRupiah(p.jumboPrice)}</span></>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function InvoiceManager() {
  const [tab, setTab] = useState<"list" | "form">("list");
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [store, setStore] = useState<PdfStoreSettings>({
    storeName: "Toko Kemeja Alisan",
    address: "",
    contact: "",
    email: "",
    brandColor: "#2A2B2D",
    paymentInfo: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // List filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingNo, setEditingNo] = useState<string>("");
  const [date, setDate] = useState(todayISO());
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [status, setStatus] = useState<InvoiceRecord["status"]>("Baru");
  const [items, setItems] = useState<InvoiceItem[]>([emptyItem()]);
  const [globalDiscStr, setGlobalDiscStr] = useState("");
  const [shippingMethod, setShippingMethod] = useState("");
  const [shippingCostStr, setShippingCostStr] = useState("");
  const [insuranceFeeStr, setInsuranceFeeStr] = useState("");
  const [customFeeLabel, setCustomFeeLabel] = useState("");
  const [customFeeAmountStr, setCustomFeeAmountStr] = useState("");
  const [dpStr, setDpStr] = useState("");
  const [cashbackStr, setCashbackStr] = useState("");

  // Mass Offer / Discount Adjustment Tool state
  const [showMassOfferTool, setShowMassOfferTool] = useState(false);
  const [massOfferMode, setMassOfferMode] = useState<"percent" | "flat_price" | "discount_amount">("percent");
  const [massOfferValue, setMassOfferValue] = useState("");

  // Mass Import Text state (format: B1, S (5) @157.000)
  const [showMassImport, setShowMassImport] = useState(false);
  const [massImportText, setMassImportText] = useState("");
  const [massImportWarnings, setMassImportWarnings] = useState<string[]>([]);

  // Preview modal
  const [previewInv, setPreviewInv] = useState<InvoiceRecord | null>(null);
  const [showSkuPdf, setShowSkuPdf] = useState(true);

  async function fetchAll() {
    setLoading(true);
    try {
      const [invRes, prodRes, setRes] = await Promise.all([
        fetch("/api/invoices"),
        fetch("/api/stock"),
        fetch("/api/settings"),
      ]);
      if (invRes.ok) {
        const d = await invRes.json();
        setInvoices(d.data || []);
      }
      if (prodRes.ok) {
        const d = await prodRes.json();
        setProducts(d.data || []);
      }
      if (setRes.ok) {
        const d = await setRes.json();
        if (d.data) setStore(d.data);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/invoices"),
      fetch("/api/stock"),
      fetch("/api/settings"),
    ])
      .then(async ([invRes, prodRes, setRes]) => {
        if (!active) return;
        if (invRes.ok) {
          const d = await invRes.json();
          setInvoices(d.data || []);
        }
        if (prodRes.ok) {
          const d = await prodRes.json();
          setProducts(d.data || []);
        }
        if (setRes.ok) {
          const d = await setRes.json();
          if (d.data) setStore(d.data);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totals = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let itemsSum = 0;

    for (const item of items) {
      const res = calcItemTotal(item);
      subtotal += res.base;
      discountTotal += res.disc;
      taxTotal += res.tax;
      itemsSum += res.total;
    }

    const globalDiscount = parseRupiahToInt(globalDiscStr);
    const shippingCost = parseRupiahToInt(shippingCostStr);
    const insuranceFee = parseRupiahToInt(insuranceFeeStr);
    const customFeeAmount = parseRupiahToInt(customFeeAmountStr);

    const grandTotal = Math.max(
      0,
      Math.round(
        itemsSum - globalDiscount + shippingCost + insuranceFee + customFeeAmount
      )
    );
    const dp = parseRupiahToInt(dpStr);
    const cashback = parseRupiahToInt(cashbackStr);
    const sisa = grandTotal - dp - cashback;

    return {
      subtotal: Math.round(subtotal),
      discountTotal: Math.round(discountTotal),
      taxTotal: Math.round(taxTotal),
      globalDiscount,
      shippingCost,
      insuranceFee,
      customFeeLabel: customFeeLabel.trim(),
      customFeeAmount,
      grandTotal,
      dp,
      cashback,
      sisa,
    };
  }, [
    items,
    globalDiscStr,
    shippingCostStr,
    insuranceFeeStr,
    customFeeLabel,
    customFeeAmountStr,
    dpStr,
    cashbackStr,
  ]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: invoices.length };
    for (const s of INVOICE_STATUSES) counts[s] = 0;
    for (const inv of invoices) {
      counts[inv.status] = (counts[inv.status] || 0) + 1;
    }
    return counts;
  }, [invoices]);

  const invoiceSummary = useMemo(() => {
    let unpaidCount = 0;
    let totalPiutang = 0;
    let totalNilai = 0;
    for (const inv of invoices) {
      if (inv.status !== "Batal") {
        totalNilai += inv.grandTotal;
      }
      if (inv.status !== "Lunas" && inv.status !== "Batal") {
        unpaidCount += 1;
        totalPiutang += Math.max(0, inv.sisa);
      }
    }
    return { unpaidCount, totalPiutang, totalNilai };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchStatus = statusFilter === "ALL" || inv.status === statusFilter;
      const matchText =
        !q ||
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerPhone.toLowerCase().includes(q);
      return matchStatus && matchText;
    });
  }, [invoices, search, statusFilter]);

  function resetForm() {
    setEditingId(null);
    setEditingNo("");
    setDate(todayISO());
    setCustomerName("");
    setCustomerPhone("");
    setCustomerAddress("");
    setStatus("Baru");
    setItems([emptyItem()]);
    setGlobalDiscStr("");
    setShippingMethod("");
    setShippingCostStr("");
    setInsuranceFeeStr("");
    setCustomFeeLabel("");
    setCustomFeeAmountStr("");
    setDpStr("");
    setCashbackStr("");
    setShowMassOfferTool(false);
  }

  function handleApplyMassImport() {
    setFeedback(null);
    setMassImportWarnings([]);
    if (!massImportText.trim()) {
      setFeedback({
        type: "err",
        text: "Tempel daftar item terlebih dahulu.",
      });
      return;
    }

    const DATE_LINE_RE =
      /^(?:[-*•#>]+\s*)?(?:(?:tgl|tanggal)[:\s]*)?(\d{1,4}[/-]\d{1,2}[/-]\d{1,4})\s*$/i;

    const prodByCode = new Map<string, ProductOption>();
    const prodBySku = new Map<string, ProductOption>();
    for (const p of products) {
      if (p.warehouseCode?.trim()) {
        prodByCode.set(p.warehouseCode.trim().toUpperCase(), p);
      }
      if (p.sku?.trim()) {
        prodBySku.set(p.sku.trim().toUpperCase(), p);
      }
    }

    const warnings: string[] = [];
    const imported: InvoiceItem[] = [];
    const lines = massImportText.split(/\r?\n/);

    lines.forEach((raw, idx) => {
      const line = raw.trim();
      if (!line || line.startsWith("#") || line.startsWith("//")) return;
      if (DATE_LINE_RE.test(line)) return;

      let clean = line
        .replace(/^[-*•#>]\s*/, "")
        .replace(/^\d+[\.)]\s*/, "")
        .trim();

      // Extract optional @harga at the end (e.g. @157.000, @157000, @Rp 157.000)
      let offerPrice: number | undefined;
      const priceMatch = clean.match(
        /^(.*?)\s*@\s*(?:rp\.?\s*)?([\d.,]+)\s*$/i
      );
      if (priceMatch) {
        const parsedPrice = parseInt(priceMatch[2].replace(/[^\d]/g, ""), 10);
        if (!Number.isNaN(parsedPrice) && parsedPrice > 0) {
          offerPrice = parsedPrice;
        }
        clean = priceMatch[1].trim();
      }

      // Extract qty at the end: (5), [5], or trailing number
      let qty = 0;
      let matchedQty = false;
      const parenQty = clean.match(/^(.*?)\s*[\(\[]\s*(\d+)\s*[\)\]]\s*$/);
      if (parenQty) {
        matchedQty = true;
        qty = parseInt(parenQty[2], 10) || 0;
        clean = parenQty[1].trim();
      } else {
        const altQty = clean.match(
          /^(.*?)(?:,\s*|\s+[xX:=]\s*|\s+qty\s*|\s+)(\d+)\s*$/i
        );
        if (altQty) {
          matchedQty = true;
          qty = parseInt(altQty[2], 10) || 0;
          clean = altQty[1].trim();
        }
      }

      let code = "";
      let rawSize = "";
      if (matchedQty) {
        if (clean.includes(",")) {
          const parts = clean.split(",");
          code = parts[0].trim();
          rawSize = parts.slice(1).join(",").trim();
        } else if (clean.includes("\t")) {
          const parts = clean.split("\t");
          code = parts[0].trim();
          rawSize = parts.slice(1).join(" ").trim();
        } else if (clean.includes(" - ")) {
          const parts = clean.split(" - ");
          code = parts[0].trim();
          rawSize = parts.slice(1).join(" ").trim();
        } else if (clean.includes("-")) {
          const parts = clean.split("-");
          code = parts[0].trim();
          rawSize = parts.slice(1).join("-").trim();
        } else {
          const halfMatch = clean.match(/^(.*?)\s+(\d{1,2}\s+(?:1\/2|½))$/i);
          if (halfMatch) {
            code = halfMatch[1].trim();
            rawSize = halfMatch[2].trim();
          } else {
            const lastSpace = clean.lastIndexOf(" ");
            if (lastSpace !== -1) {
              code = clean.slice(0, lastSpace).trim();
              rawSize = clean.slice(lastSpace + 1).trim();
            }
          }
        }
      }

      if (!code || !rawSize || qty <= 0) {
        warnings.push(
          `Baris ${idx + 1} (${line}): Format tidak valid. Gunakan: B1, S (5) atau B1, S (5) @157.000`
        );
        return;
      }

      const prod =
        prodByCode.get(code.toUpperCase()) || prodBySku.get(code.toUpperCase());
      if (!prod) {
        warnings.push(
          `Baris ${idx + 1} (${line}): Kode gudang/SKU "${code}" tidak ditemukan di Management Stok`
        );
        return;
      }

      const numericSize = toAlisanNumericSize(rawSize);
      const sizeOpt = ALISAN_SIZE_OPTIONS.find((o) => o.numeric === numericSize);
      if (!sizeOpt) {
        warnings.push(
          `Baris ${idx + 1} (${line}): Ukuran "${rawSize}" tidak dikenali`
        );
        return;
      }

      const pairedSize = sizeOpt.paired;
      const normalPrice =
        isJumboSize(pairedSize) && prod.jumboPrice > 0
          ? prod.jumboPrice
          : prod.price;

      const hasOffer = offerPrice !== undefined && offerPrice > 0;
      const unitPrice = hasOffer ? offerPrice! : normalPrice;

      imported.push({
        sku: prod.sku || "",
        name: prod.name,
        size: pairedSize,
        qty,
        uom: prod.uom || "Pcs",
        price: normalPrice,
        discountType: hasOffer ? "offer_price" : "percent",
        offerPrice: hasOffer ? offerPrice : undefined,
        discPrc: 0,
        taxPrc: 0,
        total: Math.round(qty * unitPrice),
      });
    });

    if (warnings.length > 0) {
      setMassImportWarnings(warnings);
    }

    if (imported.length === 0) {
      setFeedback({
        type: "err",
        text: "Tidak ada item valid yang dapat ditambahkan.",
      });
      return;
    }

    setItems((prev) => {
      const existingNonEmpty = prev.filter((i) => i.name.trim() !== "");
      return [...existingNonEmpty, ...imported];
    });
    setMassImportText("");
    setShowMassImport(false);
    setFeedback({
      type: "ok",
      text: `${imported.length} item berhasil ditambahkan ke draft invoice.`,
    });
  }

  function startCreate() {
    resetForm();
    setFeedback(null);
    setTab("form");
  }

  function startEdit(inv: InvoiceRecord) {
    setEditingId(inv.id);
    setEditingNo(inv.invoiceNo);
    setDate(inv.date);
    setCustomerName(inv.customerName);
    setCustomerPhone(inv.customerPhone);
    setCustomerAddress(inv.customerAddress);
    setStatus(inv.status);
    setItems(
      inv.itemsJson.length > 0
        ? inv.itemsJson.map((i) => ({
            ...i,
            discountType: i.discountType || (i.offerPrice && i.offerPrice > 0 ? "offer_price" : "percent"),
          }))
        : [emptyItem()]
    );
    setGlobalDiscStr(inv.globalDiscount > 0 ? formatRupiahInput(String(inv.globalDiscount)) : "");
    setShippingMethod(inv.shippingMethod || "");
    setShippingCostStr(inv.shippingCost > 0 ? formatRupiahInput(String(inv.shippingCost)) : "");
    setInsuranceFeeStr(inv.insuranceFee > 0 ? formatRupiahInput(String(inv.insuranceFee)) : "");
    setCustomFeeLabel(inv.customFeeLabel || "");
    setCustomFeeAmountStr(inv.customFeeAmount > 0 ? formatRupiahInput(String(inv.customFeeAmount)) : "");
    setDpStr(inv.dp > 0 ? formatRupiahInput(String(inv.dp)) : "");
    setCashbackStr(inv.cashback > 0 ? formatRupiahInput(String(inv.cashback)) : "");
    setShowMassOfferTool(false);
    setFeedback(null);
    setTab("form");
  }

  function updateItem(idx: number, patch: Partial<InvoiceItem>) {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        next.total = calcItemTotal(next).total;
        return next;
      })
    );
  }

  function handleSelectProduct(idx: number, prod: ProductOption) {
    const currentSize = items[idx]?.size || "";
    const resolvedPrice =
      isJumboSize(currentSize) && prod.jumboPrice > 0
        ? prod.jumboPrice
        : prod.price;
    updateItem(idx, {
      sku: prod.sku,
      name: prod.name,
      uom: prod.uom,
      price: resolvedPrice,
      offerPrice: items[idx]?.offerPrice || resolvedPrice,
    });
  }

  function handleSizeChange(idx: number, newSize: string) {
    const row = items[idx];
    const prod = products.find(
      (p) =>
        (row?.sku && p.sku === row.sku) ||
        (row?.name && p.name === row.name)
    );
    if (prod) {
      const resolvedPrice =
        isJumboSize(newSize) && prod.jumboPrice > 0
          ? prod.jumboPrice
          : prod.price;
      updateItem(idx, { size: newSize, price: resolvedPrice });
    } else {
      updateItem(idx, { size: newSize });
    }
  }

  function applyMassOfferAdjustment() {
    const val = parseRupiahToInt(massOfferValue);
    if (val <= 0) {
      setFeedback({
        type: "err",
        text: "Masukkan nominal atau persentase penawaran yang valid (> 0).",
      });
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        const next = { ...item };
        if (massOfferMode === "percent") {
          next.discountType = "percent";
          next.discPrc = Math.min(100, val);
        } else if (massOfferMode === "flat_price") {
          next.discountType = "offer_price";
          next.offerPrice = val;
        } else if (massOfferMode === "discount_amount") {
          next.discountType = "offer_price";
          next.offerPrice = Math.max(0, item.price - val);
        }
        next.total = calcItemTotal(next).total;
        return next;
      })
    );

    setFeedback({
      type: "ok",
      text: `Berhasil menyesuaikan penawaran untuk seluruh (${items.length}) item transaksi draft invoice.`,
    });
    setShowMassOfferTool(false);
    setMassOfferValue("");
  }

  async function handleSaveInvoice() {
    setFeedback(null);
    const validItems = items.filter((i) => i.name.trim() && i.qty > 0);
    if (!date || !customerName.trim() || validItems.length === 0) {
      setFeedback({
        type: "err",
        text: "Tanggal, nama pelanggan, dan minimal 1 item transaksi wajib diisi.",
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        date,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        itemsJson: validItems,
        ...totals,
        shippingMethod: shippingMethod.trim(),
        status,
      };

      const url = editingId ? `/api/invoices/${editingId}` : "/api/invoices";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal menyimpan invoice." });
        return;
      }

      await fetchAll();
      setFeedback({
        type: "ok",
        text: editingId
          ? `Invoice ${editingNo} berhasil diperbarui.`
          : `Invoice ${data.data?.invoiceNo || ""} berhasil dibuat.`,
      });
      resetForm();
      setTab("list");
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(id: number, newStatus: InvoiceRecord["status"]) {
    const res = await fetch(`/api/invoices/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statusOnly: true, status: newStatus }),
    });
    if (res.ok) {
      setInvoices((prev) =>
        prev.map((inv) => (inv.id === id ? { ...inv, status: newStatus } : inv))
      );
    }
  }

  async function handleDelete(inv: InvoiceRecord) {
    if (!window.confirm(`Hapus invoice ${inv.invoiceNo} (${inv.customerName})?`)) {
      return;
    }
    const res = await fetch(`/api/invoices/${inv.id}`, { method: "DELETE" });
    if (res.ok) {
      setInvoices((prev) => prev.filter((x) => x.id !== inv.id));
    }
  }

  function buildDraftForPreview(): InvoiceRecord {
    return {
      id: editingId || 0,
      invoiceNo: editingNo || "DRAFT",
      date,
      customerName: customerName || "Pelanggan",
      customerPhone,
      customerAddress,
      itemsJson: items.filter((i) => i.name.trim()),
      ...totals,
      shippingMethod,
      status,
      createdBy: "",
    };
  }

  function copyWhatsAppSummary(inv: InvoiceRecord) {
    const lines = [
      `*INVOICE ${inv.invoiceNo}*`,
      `Tanggal: ${formatDateID(inv.date)}`,
      `Kepada: ${inv.customerName}`,
      "",
      ...inv.itemsJson.map((i) => {
        const isOffer =
          i.discountType === "offer_price" &&
          i.offerPrice !== undefined &&
          i.offerPrice > 0;
        const unitPrice = isOffer ? i.offerPrice! : i.price;
        const discText = !isOffer && i.discPrc > 0 ? ` (Disc ${i.discPrc}%)` : "";
        return `- ${i.name}${i.size ? ` (${i.size})` : ""} x ${i.qty} ${i.uom} @ ${formatRupiah(unitPrice)}${discText} = ${formatRupiah(i.total)}`;
      }),
      "",
      `Subtotal: ${formatRupiah(inv.subtotal)}`,
      inv.discountTotal > 0 ? `Total Diskon Item: -${formatRupiah(inv.discountTotal)}` : "",
      inv.globalDiscount > 0 ? `Diskon Khusus: -${formatRupiah(inv.globalDiscount)}` : "",
      inv.shippingCost > 0 ? `Ongkir (${inv.shippingMethod || "Ekspedisi"}): ${formatRupiah(inv.shippingCost)}` : "",
      inv.insuranceFee > 0 ? `Asuransi Pengiriman: ${formatRupiah(inv.insuranceFee)}` : "",
      inv.customFeeAmount > 0 ? `${inv.customFeeLabel || "Biaya Tambahan"}: ${formatRupiah(inv.customFeeAmount)}` : "",
      `Grand Total: *${formatRupiah(inv.grandTotal)}*`,
      inv.dp > 0 ? `DP / Dibayar: ${formatRupiah(inv.dp)}` : "",
      inv.cashback > 0 ? `Cashback: ${formatRupiah(inv.cashback)}` : "",
      inv.sisa > 0 ? `Sisa Tagihan: *${formatRupiah(inv.sisa)}*` : "Status: *LUNAS*",
    ].filter(Boolean);

    navigator.clipboard.writeText(lines.join("\n"));
    setFeedback({ type: "ok", text: `Ringkasan ${inv.invoiceNo} disalin ke clipboard.` });
  }

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch (hanya tampil di mode Daftar Invoice) */}
      {tab === "list" && (
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Management invoice
            </h1>
            <p className="text-sm text-slate-500">
              Buat faktur penjualan, atur diskon penawaran, pantau status pembayaran, dan cetak PDF.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={startCreate}
              className="min-h-[44px] px-4 rounded-lg text-sm font-semibold bg-[#18181B] hover:bg-black text-white active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] inline-flex items-center gap-2 cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="h-4 w-4"
              >
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
              <span>Buat invoice</span>
            </button>
          </div>
        </div>
      )}

      <ToastBanner feedback={feedback} onClose={() => setFeedback(null)} />

      {tab === "list" ? (
        <div className="space-y-4">
          {/* Ringkasan Cepat Faktur */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-4">
              <p className="text-xs font-medium text-slate-500">Total faktur</p>
              <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums mt-1">
                {invoices.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-4">
              <p className="text-xs font-medium text-slate-500">
                Belum lunas ({invoiceSummary.unpaidCount} faktur)
              </p>
              <p className="text-2xl font-semibold tracking-tight text-rose-700 tabular-nums mt-1">
                {formatRupiah(invoiceSummary.totalPiutang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-4">
              <p className="text-xs font-medium text-slate-500">
                Total nilai faktur aktif
              </p>
              <p className="text-2xl font-semibold tracking-tight text-[#2a2b2d] tabular-nums mt-1">
                {formatRupiah(invoiceSummary.totalNilai)}
              </p>
            </div>
          </div>

          {/* Tabel & Daftar Invoice */}
          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            {/* Search & Status Filter Bar */}
            <div className="p-4 sm:p-5 border-b border-slate-200/80 space-y-3.5">
              <div className="relative">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari no invoice, nama pembeli, atau no HP..."
                  aria-label="Cari invoice"
                  className="w-full min-h-[44px] rounded-lg border border-slate-200/90 bg-slate-50/50 focus:bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2a2b2d] transition-colors duration-200"
                />
              </div>

              <div
                role="group"
                aria-label="Filter status invoice"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              >
                <button
                  type="button"
                  onClick={() => setStatusFilter("ALL")}
                  aria-pressed={statusFilter === "ALL"}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.98] ${
                    statusFilter === "ALL"
                      ? "bg-[#2a2b2d] text-white"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                  }`}
                >
                  Semua <span className="tabular-nums opacity-80 ml-0.5">({statusCounts.ALL})</span>
                </button>
                {INVOICE_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    aria-pressed={statusFilter === s}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.98] ${
                      statusFilter === s
                        ? "bg-[#2a2b2d] text-white"
                        : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                    }`}
                  >
                    {s} <span className="tabular-nums opacity-80 ml-0.5">({statusCounts[s] || 0})</span>
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="p-5 space-y-3" aria-busy="true" aria-label="Memuat data invoice">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div
                    key={row}
                    className="h-14 rounded-lg bg-slate-100/80 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div className="px-5 py-14 text-center space-y-2.5">
                <p className="text-sm font-semibold text-slate-800">
                  {invoices.length === 0
                    ? "Belum ada invoice tercatat"
                    : "Tidak ada invoice yang cocok"}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {invoices.length === 0
                    ? "Mulai buat faktur penjualan pertama untuk pelanggan kemeja Alisan."
                    : "Coba ubah kata kunci pencarian atau pilih filter status lainnya."}
                </p>
                <div className="pt-2">
                  {invoices.length === 0 ? (
                    <button
                      type="button"
                      onClick={startCreate}
                      className="min-h-[40px] px-4 rounded-lg bg-[#2a2b2d] hover:bg-[#162C48] text-white text-xs font-semibold active:scale-[0.98] transition-all duration-200"
                    >
                      Buat invoice baru
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setStatusFilter("ALL");
                      }}
                      className="min-h-[40px] px-4 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold active:scale-[0.98] transition-all duration-200"
                    >
                      Reset filter
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs text-slate-500">
                        <th className="py-3.5 pl-5 pr-4 font-semibold">Invoice</th>
                        <th className="py-3.5 px-3 font-semibold">Pelanggan</th>
                        <th className="py-3.5 px-3 font-semibold text-right">Total</th>
                        <th className="py-3.5 px-3 font-semibold text-right">Sisa tagihan</th>
                        <th className="py-3.5 px-3 font-semibold">Status</th>
                        <th className="py-3.5 pl-3 pr-5 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredInvoices.map((inv) => (
                        <tr
                          key={inv.id}
                          className="hover:bg-slate-50/70 transition-colors duration-200"
                        >
                          <td className="py-3.5 pl-5 pr-4">
                            <div className="font-mono text-xs font-semibold text-slate-900">
                              {inv.invoiceNo}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {formatDateID(inv.date)}
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-medium text-slate-900">
                              {inv.customerName}
                            </div>
                            {inv.customerPhone && (
                              <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                                {inv.customerPhone}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(inv.grandTotal)}
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums font-medium">
                            {inv.sisa > 0 ? (
                              <span className="text-rose-700">
                                {formatRupiah(inv.sisa)}
                              </span>
                            ) : (
                              <span className="text-slate-400">Lunas</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <ModernSelect
                              value={inv.status}
                              onChange={(val) =>
                                handleQuickStatus(
                                  inv.id,
                                  val as InvoiceRecord["status"]
                                )
                              }
                              options={INVOICE_STATUSES.map((s) => ({
                                value: s,
                                label: s,
                              }))}
                              ariaLabel={`Ubah status ${inv.invoiceNo}`}
                              triggerClassName={`min-h-[34px] text-xs font-semibold px-2.5 py-1 rounded-lg border ${STATUS_BADGE[inv.status]}`}
                              className="w-36"
                            />
                          </td>
                          <td className="py-3.5 pl-3 pr-5">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewInv(inv)}
                                aria-label={`Preview PDF ${inv.invoiceNo}`}
                                title="Preview & Cetak PDF"
                                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer transition-colors"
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
                                    d="M6 2.5h5.5L15.5 6.5v11A1.5 1.5 0 0 1 14 19H6a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 6 2.5z"
                                    strokeLinejoin="round"
                                  />
                                  <path
                                    d="M11.5 2.5v4h4M7.5 11h5M7.5 14h3.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => copyWhatsAppSummary(inv)}
                                aria-label={`Salin WhatsApp ${inv.invoiceNo}`}
                                title="Salin Ringkasan WhatsApp"
                                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-600 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer transition-colors"
                              >
                                <svg
                                  className="w-4 h-4"
                                  viewBox="0 0 20 20"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.7"
                                  aria-hidden="true"
                                >
                                  <rect
                                    x="7"
                                    y="7"
                                    width="9.5"
                                    height="10.5"
                                    rx="1.5"
                                    strokeLinejoin="round"
                                  />
                                  <path
                                    d="M13 7V4.5A1.5 1.5 0 0 0 11.5 3H5A1.5 1.5 0 0 0 3.5 4.5v8A1.5 1.5 0 0 0 5 14h2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEdit(inv)}
                                aria-label={`Edit ${inv.invoiceNo}`}
                                title="Edit Invoice"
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
                                onClick={() => handleDelete(inv)}
                                aria-label={`Hapus ${inv.invoiceNo}`}
                                title="Hapus Invoice"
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
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden p-4 space-y-3">
                  {filteredInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="border border-slate-200/80 rounded-xl p-4 space-y-3 bg-white"
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900">
                            {inv.invoiceNo}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                            {inv.customerName}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {formatDateID(inv.date)}
                          </div>
                        </div>
                        <ModernSelect
                          value={inv.status}
                          onChange={(val) =>
                            handleQuickStatus(
                              inv.id,
                              val as InvoiceRecord["status"]
                            )
                          }
                          options={INVOICE_STATUSES.map((s) => ({
                            value: s,
                            label: s,
                          }))}
                          ariaLabel={`Ubah status ${inv.invoiceNo}`}
                          triggerClassName={`min-h-[36px] text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${STATUS_BADGE[inv.status]}`}
                          menuAlign="right"
                          className="shrink-0"
                        />
                      </div>

                      <div className="rounded-lg bg-slate-50/90 border border-slate-100 px-3 py-2.5 space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Grand total</span>
                          <strong className="text-slate-900 tabular-nums">
                            {formatRupiah(inv.grandTotal)}
                          </strong>
                        </div>
                        {inv.sisa > 0 && (
                          <div className="flex justify-between text-xs">
                            <span className="text-rose-600">Sisa tagihan</span>
                            <strong className="text-rose-700 tabular-nums">
                              {formatRupiah(inv.sisa)}
                            </strong>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewInv(inv)}
                          className="min-h-[44px] rounded-lg border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-all"
                        >
                          Lihat PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(inv)}
                          className="min-h-[44px] rounded-lg border border-[#2a2b2d]/25 bg-[#2a2b2d]/5 text-xs font-semibold text-[#2a2b2d] hover:bg-[#2a2b2d]/10 active:scale-[0.98] transition-all"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => copyWhatsAppSummary(inv)}
                          className="min-h-[44px] rounded-lg border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-all"
                        >
                          Salin teks WA
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(inv)}
                          className="min-h-[44px] rounded-lg border border-rose-200/90 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 active:scale-[0.98] transition-all"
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
        </div>
      ) : (
        /* Form Buat / Edit Invoice */
        <div className="space-y-5">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setTab("list")}
              aria-label="Kembali ke Daftar Invoice"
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
                {editingId ? `Edit Invoice ${editingNo}` : "Buat Invoice Baru"}
              </h1>
              <p className="text-sm text-zinc-500 mt-0.5">
                Faktur mandiri untuk penawaran dan penjualan resmi kemeja Alisan
              </p>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-6">

          {/* Info Pelanggan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Tanggal
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                required
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Nama Pelanggan
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Bpk/Ibu ..."
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                No. WhatsApp / HP
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="08..."
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Status
              </label>
              <ModernSelect
                value={status}
                onChange={(val) => setStatus(val as InvoiceRecord["status"])}
                options={INVOICE_STATUSES.map((s) => ({ value: s, label: s }))}
                ariaLabel="Status invoice"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
                Alamat Pengiriman
              </label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="Alamat lengkap pengiriman"
                className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          {/* Item Transaksi & Fitur Penyesuaian Harga Penawaran Massal */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-2">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-gray-800 flex items-center gap-2">
                  <span>Item Transaksi Kemeja</span>
                  <span className="text-xs font-normal text-gray-500">
                    ({items.length} item)
                  </span>
                </h3>
                <p className="text-xs text-gray-500">
                  Ketik di kolom pencarian produk untuk memilih stok kemeja Alisan atau input bebas.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMassImport((prev) => !prev)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    showMassImport
                      ? "bg-[#18181B] text-white border-[#18181B]"
                      : "bg-white text-zinc-800 border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  {showMassImport ? "Tutup Import Massal" : "Import Massal (Teks)"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMassOfferTool((prev) => !prev)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
                    showMassOfferTool
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                  }`}
                >
                  <span>⚡</span> Sesuaikan Penawaran Massal
                </button>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, emptyItem()])}
                  className="min-h-[40px] px-3.5 rounded-lg border border-[#2A2B2D] text-xs font-semibold text-[#2A2B2D] hover:bg-[#2A2B2D]/5 cursor-pointer flex items-center gap-1"
                >
                  <span>+</span> Tambah Baris
                </button>
              </div>
            </div>

            {/* Panel Import Massal Teks ke Item Invoice */}
            {showMassImport && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-zinc-800 mb-1">
                    Import Item Massal (Format: [Kode Gudang], [Ukuran] ([Qty]) [@Harga Penawaran])
                  </label>
                  <p className="text-xs text-zinc-600 mb-2">
                    Tambahkan <code>@harga</code> di akhir baris untuk harga penawaran khusus. Jika tanpa <code>@harga</code>, otomatis memakai harga jual Standar (13½–16) atau Jumbo (16½–17½) dari Management Stok.
                  </p>
                  <textarea
                    rows={5}
                    value={massImportText}
                    onChange={(e) => setMassImportText(e.target.value)}
                    placeholder={`B1, S (5) @157.000\nPUTIH, XL (2)\nC6, 15½ (3) @160.000`}
                    className="w-full rounded-lg border border-zinc-300 p-3 text-sm font-mono bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-none"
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
                    className="min-h-[44px] px-4 rounded-lg bg-[#18181B] hover:bg-black text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Masukkan ke Item Invoice
                  </button>
                </div>
              </div>
            )}

            {/* Panel Sesuaikan Harga Penawaran Massal (Terapkan ke Semua List Draft) */}
            {showMassOfferTool && (
              <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-amber-900 flex items-center gap-1.5">
                    <span>⚡</span> Penyesuaian Diskon / Harga Penawaran Massal (Semua Item Draft)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMassOfferTool(false)}
                    className="text-xs text-amber-800 hover:text-amber-950 font-bold"
                  >
                    ✕ Tutup
                  </button>
                </div>
                <p className="text-xs text-amber-800">
                  Ubah diskon atau harga penawaran sekaligus untuk semua kemeja yang ada di draft invoice ini.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMassOfferMode("percent")}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border ${
                      massOfferMode === "percent"
                        ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                  >
                    Diskon Persen (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMassOfferMode("flat_price")}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border ${
                      massOfferMode === "flat_price"
                        ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                  >
                    Harga Penawaran Flat (Rp)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMassOfferMode("discount_amount")}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border ${
                      massOfferMode === "discount_amount"
                        ? "bg-[#2A2B2D] text-white border-[#2A2B2D]"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                  >
                    Potongan Harga per Pcs (Rp)
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <div className="flex-1">
                    <input
                      type="text"
                      value={massOfferValue}
                      onChange={(e) =>
                        setMassOfferValue(
                          massOfferMode === "percent"
                            ? e.target.value.replace(/[^0-9]/g, "")
                            : formatRupiahInput(e.target.value)
                        )
                      }
                      placeholder={
                        massOfferMode === "percent"
                          ? "Masukkan persen diskon (contoh: 10 untuk 10%)"
                          : massOfferMode === "flat_price"
                            ? "Masukkan harga penawaran baru (contoh: Rp 140.000)"
                            : "Masukkan potongan per kemeja (contoh: Rp 15.000)"
                      }
                      className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3.5 text-sm bg-white"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={applyMassOfferAdjustment}
                    className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-xs font-bold shrink-0"
                  >
                    Terapkan ke Semua ({items.length}) Item
                  </button>
                </div>
              </div>
            )}

            {/* List Baris Item Transaksi */}
            <div className="space-y-3">
              {items.map((item, idx) => {
                const isOfferMode = item.discountType === "offer_price";

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 sm:p-4 space-y-3 focus-within:border-gray-400"
                  >
                    {/* Baris 1: Pencarian Produk, Nama Produk, Ukuran, SKU */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-5">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          Cari Produk (Bisa Diketik)
                        </label>
                        <SearchableProductCombobox
                          products={products}
                          value={item.name}
                          onSelectProduct={(p) => handleSelectProduct(idx, p)}
                          onTextChange={(name) => updateItem(idx, { name })}
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          Nama Bebas / Tambahan
                        </label>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateItem(idx, { name: e.target.value })}
                          placeholder="Nama kemeja..."
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          Ukuran
                        </label>
                        <input
                          type="text"
                          list={`alisan-sizes-${idx}`}
                          value={item.size}
                          onChange={(e) => handleSizeChange(idx, e.target.value)}
                          placeholder="15 / M"
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                        />
                        <datalist id={`alisan-sizes-${idx}`}>
                          {ALISAN_SIZE_OPTIONS.map((s) => (
                            <option key={s.paired} value={s.paired} />
                          ))}
                          {ALISAN_SIZE_OPTIONS.map((s) => (
                            <option key={s.letter} value={s.letter} />
                          ))}
                          {ALISAN_SIZE_OPTIONS.map((s) => (
                            <option key={s.numeric} value={s.numeric} />
                          ))}
                        </datalist>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          SKU (Internal)
                        </label>
                        <input
                          type="text"
                          value={item.sku}
                          onChange={(e) => updateItem(idx, { sku: e.target.value })}
                          placeholder="SKU"
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white font-mono"
                        />
                      </div>
                    </div>

                    {/* Baris 2: Qty, Satuan, Harga Normal, Opsi Diskon (Persen vs Harga Penawaran), Pajak, Total */}
                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end pt-1 border-t border-gray-200/60">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          Qty & Satuan
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) =>
                              updateItem(idx, { qty: Math.max(0, Number(e.target.value)) })
                            }
                            className="w-16 min-h-[44px] rounded-lg border border-gray-300 px-2 text-sm bg-white tabular-nums text-center font-bold"
                          />
                          <ModernSelect
                            value={item.uom}
                            onChange={(val) => updateItem(idx, { uom: val })}
                            options={[
                              { value: "Pcs", label: "Pcs" },
                              { value: "Lusin", label: "Lusin" },
                              { value: "Kodi", label: "Kodi" },
                            ]}
                            ariaLabel="Satuan item"
                            className="flex-1"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          Harga Normal (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={item.price}
                          onChange={(e) =>
                            updateItem(idx, {
                              price: Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                        />
                      </div>

                      {/* Kontrol Opsi Diskon: Tab Persen vs Harga Penawaran */}
                      <div className="col-span-2 sm:col-span-4 space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold uppercase text-gray-600">
                            Opsi Diskon
                          </label>
                          <div className="inline-flex rounded-md p-0.5 bg-gray-200 text-[10px]">
                            <button
                              type="button"
                              onClick={() => updateItem(idx, { discountType: "percent" })}
                              className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                                !isOfferMode
                                  ? "bg-white text-gray-900 shadow-sm"
                                  : "text-gray-600 hover:text-gray-900"
                              }`}
                            >
                              Diskon %
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(idx, {
                                  discountType: "offer_price",
                                  offerPrice: item.offerPrice || item.price,
                                })
                              }
                              className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                                isOfferMode
                                  ? "bg-amber-600 text-white shadow-sm"
                                  : "text-gray-600 hover:text-gray-900"
                              }`}
                            >
                              Harga Penawaran
                            </button>
                          </div>
                        </div>

                        {isOfferMode ? (
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-xs text-gray-400 font-medium">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={item.offerPrice || ""}
                              onChange={(e) =>
                                updateItem(idx, {
                                  offerPrice: Math.max(0, Number(e.target.value)),
                                })
                              }
                              placeholder="Harga ditawar..."
                              className="w-full min-h-[44px] rounded-lg border border-amber-300 pl-9 pr-3 text-sm bg-white font-bold text-amber-900 tabular-nums focus:border-amber-600"
                            />
                            <span className="block text-[10px] text-gray-500 font-medium mt-0.5">
                              Harga di invoice langsung mengikut penawaran ini (tanpa baris diskon di bawah).
                            </span>
                          </div>
                        ) : (
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={item.discPrc}
                              onChange={(e) =>
                                updateItem(idx, {
                                  discPrc: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums pr-8"
                            />
                            <span className="absolute right-3 top-3 text-xs text-gray-400 font-bold">
                              %
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
                          Pajak %
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={item.taxPrc}
                          onChange={(e) =>
                            updateItem(idx, {
                              taxPrc: Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full min-h-[44px] rounded-lg border border-gray-300 px-2 text-sm bg-white tabular-nums text-center"
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-3 flex items-center justify-between gap-2">
                        <div className="text-right flex-1">
                          <span className="block text-[11px] font-semibold uppercase text-gray-500">
                            Total Baris
                          </span>
                          <span className="text-sm font-bold tabular-nums text-gray-900">
                            {formatRupiah(item.total)}
                          </span>
                        </div>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Hapus baris item"
                            className="h-11 w-11 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center shrink-0"
                            title="Hapus baris ini"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pengiriman, Additional Charges (Asuransi & Biaya Custom), dan Ringkasan Pembayaran */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t border-gray-200">
            {/* Kolom Kiri: Biaya Pengiriman & Additional Fees */}
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
                <span>📦</span> Pengiriman & Biaya Tambahan (Additional)
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Kurir / Ekspedisi Pengiriman
                </label>
                <input
                  type="text"
                  value={shippingMethod}
                  onChange={(e) => setShippingMethod(e.target.value)}
                  placeholder="Contoh: JNE / J&T / SiCepat / Kurir Toko"
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                    Ongkos Kirim (Rp)
                  </label>
                  <input
                    type="text"
                    value={shippingCostStr}
                    onChange={(e) =>
                      setShippingCostStr(formatRupiahInput(e.target.value))
                    }
                    placeholder="Rp 0"
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                  />
                </div>

                {/* Additional: Asuransi Pengiriman */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                    Asuransi Pengiriman (Rp)
                  </label>
                  <input
                    type="text"
                    value={insuranceFeeStr}
                    onChange={(e) =>
                      setInsuranceFeeStr(formatRupiahInput(e.target.value))
                    }
                    placeholder="Rp 0"
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                  />
                </div>
              </div>

              {/* Additional: Custom Fee (Label & Amount) */}
              <div className="rounded-xl border border-gray-200 p-3.5 bg-gray-50/50 space-y-2.5">
                <span className="block text-xs font-bold text-gray-700">
                  Additional Custom (Biaya Tambahan Lainnya)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">
                      Nama / Keterangan Biaya
                    </label>
                    <input
                      type="text"
                      value={customFeeLabel}
                      onChange={(e) => setCustomFeeLabel(e.target.value)}
                      placeholder="Misal: Biaya Packing Kayu / Admin"
                      className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">
                      Nominal Biaya (Rp)
                    </label>
                    <input
                      type="text"
                      value={customFeeAmountStr}
                      onChange={(e) =>
                        setCustomFeeAmountStr(formatRupiahInput(e.target.value))
                      }
                      placeholder="Rp 0"
                      className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                  Diskon Khusus Pelanggan (Potongan Global)
                </label>
                <input
                  type="text"
                  value={globalDiscStr}
                  onChange={(e) =>
                    setGlobalDiscStr(formatRupiahInput(e.target.value))
                  }
                  placeholder="Rp 0"
                  className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm tabular-nums bg-white"
                />
              </div>
            </div>

            {/* Kolom Kanan: Rincian Kalkulasi & Pembayaran */}
            <div className="lg:col-span-7 bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Rincian Tagihan
              </div>

              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-semibold tabular-nums">
                  {formatRupiah(totals.subtotal)}
                </span>
              </div>

              {totals.discountTotal > 0 && (
                <div className="flex justify-between text-sm text-rose-700">
                  <span>Total Diskon Item / Penawaran</span>
                  <span className="tabular-nums font-semibold">
                    -{formatRupiah(totals.discountTotal)}
                  </span>
                </div>
              )}

              {totals.taxTotal > 0 && (
                <div className="flex justify-between text-sm text-emerald-700">
                  <span>Pajak Item</span>
                  <span className="tabular-nums">
                    {formatRupiah(totals.taxTotal)}
                  </span>
                </div>
              )}

              {totals.globalDiscount > 0 && (
                <div className="flex justify-between text-sm text-rose-700">
                  <span>Diskon Khusus Global</span>
                  <span className="tabular-nums">
                    -{formatRupiah(totals.globalDiscount)}
                  </span>
                </div>
              )}

              {totals.shippingCost > 0 && (
                <div className="flex justify-between text-sm text-gray-700">
                  <span>
                    {shippingMethod ? `Ongkir (${shippingMethod})` : "Ongkos Kirim"}
                  </span>
                  <span className="tabular-nums font-medium">
                    {formatRupiah(totals.shippingCost)}
                  </span>
                </div>
              )}

              {totals.insuranceFee > 0 && (
                <div className="flex justify-between text-sm text-gray-700">
                  <span>Asuransi Pengiriman</span>
                  <span className="tabular-nums font-medium">
                    {formatRupiah(totals.insuranceFee)}
                  </span>
                </div>
              )}

              {totals.customFeeAmount > 0 && (
                <div className="flex justify-between text-sm text-gray-700">
                  <span>{totals.customFeeLabel || "Biaya Tambahan Custom"}</span>
                  <span className="tabular-nums font-medium">
                    {formatRupiah(totals.customFeeAmount)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-3 border-t border-gray-300">
                <span className="font-bold text-gray-900 text-base">Grand Total</span>
                <span className="text-xl font-bold tabular-nums text-[#2A2B2D]">
                  {formatRupiah(totals.grandTotal)}
                </span>
              </div>

              {/* DP & Cashback */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-gray-200">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                    DP Masuk / Pembayaran Awal
                  </label>
                  <input
                    type="text"
                    value={dpStr}
                    onChange={(e) => setDpStr(formatRupiahInput(e.target.value))}
                    placeholder="Rp 0"
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                    Cashback (Opsional)
                  </label>
                  <input
                    type="text"
                    value={cashbackStr}
                    onChange={(e) =>
                      setCashbackStr(formatRupiahInput(e.target.value))
                    }
                    placeholder="Rp 0"
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-gray-300">
                <span className="font-bold text-rose-700">Sisa Tagihan / Kekurangan</span>
                <span className="text-lg font-bold tabular-nums text-rose-700">
                  {formatRupiah(totals.sisa)}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row justify-end gap-3 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={() => setPreviewInv(buildDraftForPreview())}
              className="min-h-[44px] px-5 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Preview & Cetak PDF
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveInvoice}
              className="min-h-[44px] px-6 rounded-lg bg-[#18181B] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan Invoice"
                  : "Simpan Invoice"}
            </button>
          </div>
        </div>
        </div>
      )}

      {/* Modal Preview & Export PDF Berbasis Teks */}
      {previewInv && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-xl">
            <div className="px-4 sm:px-6 py-3.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-gray-900">
                  Preview Invoice {previewInv.invoiceNo}
                </h3>
                <label className="inline-flex items-center gap-2 text-xs text-gray-600 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSkuPdf}
                    onChange={(e) => setShowSkuPdf(e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  Tampilkan kolom SKU di PDF
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(previewInv, store, showSkuPdf)}
                  className="min-h-[44px] px-4 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-sm font-semibold"
                >
                  Download PDF (Teks)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInv(null)}
                  className="min-h-[44px] px-3 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Tutup
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto bg-gray-100">
              <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-5 text-sm text-gray-900">
                <div className="flex flex-col sm:flex-row justify-between gap-4">
                  <div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="https://i.imgur.com/gqhMFu0.png"
                      alt={store.storeName || "Alisan Store"}
                      className="h-11 w-auto object-contain"
                    />
                    {store.address && (
                      <p className="text-xs text-gray-600 mt-2 whitespace-pre-line leading-relaxed">
                        {store.address}
                      </p>
                    )}
                    {store.contact && (
                      <p className="text-xs text-gray-600 mt-0.5">{store.contact}</p>
                    )}
                  </div>
                  <div className="sm:text-right">
                    <p
                      className="text-2xl font-bold tracking-wide"
                      style={{ color: store.brandColor || "#2A2B2D" }}
                    >
                      INVOICE
                    </p>
                    <p className="text-xs text-gray-600 mt-1">
                      No. <strong>{previewInv.invoiceNo}</strong>
                    </p>
                    <p className="text-xs text-gray-600">
                      Tanggal: {formatDateID(previewInv.date)}
                    </p>
                  </div>
                </div>

                <div className="border-l-4 pl-3 py-0.5 text-xs space-y-0.5" style={{ borderColor: store.brandColor || "#2A2B2D" }}>
                  <p className="text-gray-500">Tagihan Kepada:</p>
                  <p className="font-bold text-sm text-gray-900">
                    {previewInv.customerName}
                  </p>
                  {previewInv.customerPhone && <p>{previewInv.customerPhone}</p>}
                  {previewInv.customerAddress && <p>{previewInv.customerAddress}</p>}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse border border-gray-300">
                    <thead>
                      <tr
                        className="text-white text-left"
                        style={{ backgroundColor: store.brandColor || "#2A2B2D" }}
                      >
                        {showSkuPdf && <th className="p-2.5 border border-gray-300 text-center">SKU</th>}
                        <th className="p-2.5 border border-gray-300">DESKRIPSI</th>
                        <th className="p-2.5 border border-gray-300 text-center">QTY</th>
                        <th className="p-2.5 border border-gray-300 text-right">HARGA</th>
                        <th className="p-2.5 border border-gray-300 text-right">JUMLAH</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewInv.itemsJson.map((item, i) => {
                        const isOffer =
                          item.discountType === "offer_price" &&
                          item.offerPrice !== undefined &&
                          item.offerPrice > 0;
                        const unitPrice = isOffer ? item.offerPrice! : item.price;

                        return (
                          <tr key={i}>
                            {showSkuPdf && (
                              <td className="p-2.5 border border-gray-300 text-center">
                                {item.sku || "-"}
                              </td>
                            )}
                            <td className="p-2.5 border border-gray-300">
                              <span className="font-semibold">{item.name}</span>
                              {item.size && (
                                <span className="block text-gray-500">
                                  Ukuran: {item.size}
                                </span>
                              )}
                              {!isOffer && item.discPrc > 0 && (
                                <span className="block text-rose-600 font-medium">
                                  Diskon: {item.discPrc}%
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 border border-gray-300 text-center">
                              {item.qty} {item.uom}
                            </td>
                            <td className="p-2.5 border border-gray-300 text-right tabular-nums">
                              {formatRupiah(unitPrice)}
                            </td>
                            <td className="p-2.5 border border-gray-300 text-right font-semibold tabular-nums">
                              {formatRupiah(item.total)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <div className="w-full sm:w-72 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatRupiah(previewInv.subtotal)}</span>
                    </div>
                    {previewInv.discountTotal > 0 && (
                      <div className="flex justify-between text-rose-700">
                        <span>Diskon Item</span>
                        <span className="tabular-nums">-{formatRupiah(previewInv.discountTotal)}</span>
                      </div>
                    )}
                    {previewInv.globalDiscount > 0 && (
                      <div className="flex justify-between text-rose-700">
                        <span>Diskon Khusus</span>
                        <span className="tabular-nums">-{formatRupiah(previewInv.globalDiscount)}</span>
                      </div>
                    )}
                    {previewInv.shippingCost > 0 && (
                      <div className="flex justify-between">
                        <span>
                          {previewInv.shippingMethod
                            ? `Ongkir (${previewInv.shippingMethod})`
                            : "Ongkos Kirim"}
                        </span>
                        <span className="tabular-nums">{formatRupiah(previewInv.shippingCost)}</span>
                      </div>
                    )}
                    {previewInv.insuranceFee > 0 && (
                      <div className="flex justify-between">
                        <span>Asuransi Pengiriman</span>
                        <span className="tabular-nums">{formatRupiah(previewInv.insuranceFee)}</span>
                      </div>
                    )}
                    {previewInv.customFeeAmount > 0 && (
                      <div className="flex justify-between">
                        <span>{previewInv.customFeeLabel || "Biaya Tambahan"}</span>
                        <span className="tabular-nums">{formatRupiah(previewInv.customFeeAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-sm pt-2 border-t border-gray-300">
                      <span>GRAND TOTAL</span>
                      <span className="tabular-nums">{formatRupiah(previewInv.grandTotal)}</span>
                    </div>
                    {previewInv.dp > 0 && (
                      <div className="flex justify-between">
                        <span>DP Masuk</span>
                        <span className="tabular-nums">{formatRupiah(previewInv.dp)}</span>
                      </div>
                    )}
                    {(previewInv.dp > 0 || previewInv.cashback > 0) && (
                      <div className="flex justify-between font-bold text-rose-700 pt-1 border-t border-gray-200">
                        <span>SISA KEKURANGAN</span>
                        <span className="tabular-nums">{formatRupiah(previewInv.sisa)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {store.paymentInfo && (
                  <div
                    className="pt-4 border-t border-gray-200 text-xs text-gray-600 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeRichHtml(store.paymentInfo),
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
