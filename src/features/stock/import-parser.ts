import { matchAlisanSize } from "@/lib/alisan-sizes";

export interface StockProductLookup {
  id: number;
  sku: string;
  warehouseCode: string;
  name: string;
  sizes: { sizeLabel: string; qty: number }[];
}

export interface ParsedImportRow {
  lineNo: number;
  date: string;
  rawLine: string;
  warehouseCode: string;
  rawSize: string;
  qty: number;
  productId: number | null;
  productName: string | null;
  matchedSize: string | null;
  currentQty: number | null;
  status: "ok" | "unknown_code" | "unknown_size" | "invalid";
  error?: string;
}

const DATE_LINE_RE =
  /^(?:[-*•#>]+\s*)?(?:(?:tgl|tanggal)[:\s]*)?(\d{1,4}[/-]\d{1,2}[/-]\d{1,4})\s*$/i;

export function parseOutgoingStockText(
  text: string,
  products: StockProductLookup[]
): ParsedImportRow[] {
  const lines = text.split(/\r?\n/);
  const rows: ParsedImportRow[] = [];
  let currentDate = "";

  const productByCode = new Map<string, StockProductLookup>();
  for (const p of products) {
    if (p.warehouseCode.trim()) {
      productByCode.set(p.warehouseCode.trim().toUpperCase(), p);
    }
  }

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;

    // Ignore comment lines (e.g. "# format dengan strip", "// catatan")
    if (line.startsWith("#") || line.startsWith("//")) {
      return;
    }

    // Check if line is a date header
    const dateMatch = line.match(DATE_LINE_RE);
    if (dateMatch) {
      currentDate = dateMatch[1];
      return;
    }

    // Strip optional leading bullet, dash, hash, or list numbers (e.g. "- ", "* ", "1. ")
    let clean = line.replace(/^[-*•#>]\s*/, "").replace(/^\d+[\.)]\s*/, "").trim();

    // Extract quantity at the end:
    // Case 1: wrapped in () or [], e.g. "(1)", "[5]"
    // Case 2: separated by comma, 'x', '=', e.g. ", 1", "x 2"
    let warehouseCode = "";
    let rawSize = "";
    let qty = 1;
    let matched = false;

    const parenQtyMatch = clean.match(/^(.*?)\s*[\(\[]\s*(\d+)\s*[\)\]]\s*$/);
    if (parenQtyMatch) {
      matched = true;
      const parsed = parseInt(parenQtyMatch[2], 10);
      qty = isNaN(parsed) ? 0 : parsed;
      clean = parenQtyMatch[1].trim();
    } else {
      const altQtyMatch = clean.match(/^(.*?)(?:,\s*|\s+[xX:=]\s*|\s+qty\s*|\s+)(\d+)\s*$/i);
      if (altQtyMatch) {
        matched = true;
        const parsed = parseInt(altQtyMatch[2], 10);
        qty = isNaN(parsed) ? 0 : parsed;
        clean = altQtyMatch[1].trim();
      }
    }

    // Now split warehouseCode and rawSize from remaining clean string
    if (matched) {
      // Priority 1: comma separated, e.g. "B1, 16" or "PUTIH, 15½" or "MARUN SPC, 15½"
      if (clean.includes(",")) {
        const parts = clean.split(",");
        warehouseCode = parts[0].trim();
        rawSize = parts.slice(1).join(",").trim();
      } else if (clean.includes("\t")) {
        // Priority 2: tab separated
        const parts = clean.split("\t");
        warehouseCode = parts[0].trim();
        rawSize = parts.slice(1).join(" ").trim();
      } else if (clean.includes(" - ")) {
        // Priority 3: dash with spaces inside, e.g. "B1 - 16"
        const parts = clean.split(" - ");
        warehouseCode = parts[0].trim();
        rawSize = parts.slice(1).join(" ").trim();
      } else if (clean.includes("-")) {
        // Priority 3b: hyphen without spaces, e.g. "B1-16"
        const parts = clean.split("-");
        warehouseCode = parts[0].trim();
        rawSize = parts.slice(1).join("-").trim();
      } else {
        // Priority 4: space separated. Detect composite fractions like "15 1/2" or "14 1/2"
        const halfMatch = clean.match(/^(.*?)\s+(\d{1,2}\s+(?:1\/2|½))$/i);
        if (halfMatch) {
          warehouseCode = halfMatch[1].trim();
          rawSize = halfMatch[2].trim();
        } else {
          const lastSpace = clean.lastIndexOf(" ");
          if (lastSpace !== -1) {
            warehouseCode = clean.slice(0, lastSpace).trim();
            rawSize = clean.slice(lastSpace + 1).trim();
          }
        }
      }
    }

    if (!warehouseCode || !rawSize) {
      rows.push({
        lineNo: idx + 1,
        date: currentDate,
        rawLine: line,
        warehouseCode: "",
        rawSize: "",
        qty: 0,
        productId: null,
        productName: null,
        matchedSize: null,
        currentQty: null,
        status: "invalid",
        error: "Format baris: [Kode Gudang], [Ukuran] ([Qty])",
      });
      return;
    }

    const product = productByCode.get(warehouseCode.toUpperCase());
    if (!product) {
      rows.push({
        lineNo: idx + 1,
        date: currentDate,
        rawLine: line,
        warehouseCode,
        rawSize,
        qty,
        productId: null,
        productName: null,
        matchedSize: null,
        currentQty: null,
        status: "unknown_code",
        error: `Kode gudang "${warehouseCode}" tidak ditemukan`,
      });
      return;
    }

    const availableSizes = product.sizes.map((s) => s.sizeLabel);
    const matchedSize = matchAlisanSize(rawSize, availableSizes);
    if (!matchedSize) {
      rows.push({
        lineNo: idx + 1,
        date: currentDate,
        rawLine: line,
        warehouseCode,
        rawSize,
        qty,
        productId: product.id,
        productName: product.name,
        matchedSize: null,
        currentQty: null,
        status: "unknown_size",
        error: `Ukuran "${rawSize}" tidak ada di produk ini`,
      });
      return;
    }

    const stockEntry = product.sizes.find((s) => s.sizeLabel === matchedSize);
    rows.push({
      lineNo: idx + 1,
      date: currentDate,
      rawLine: line,
      warehouseCode,
      rawSize,
      qty,
      productId: product.id,
      productName: product.name,
      matchedSize,
      currentQty: stockEntry ? stockEntry.qty : 0,
      status: "ok",
    });
  });

  return rows;
}
