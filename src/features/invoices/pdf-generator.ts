import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { InvoiceItem } from "@/db/schema";
import { formatDateID, formatRupiah } from "@/lib/format";
import { sanitizeRichHtml } from "@/lib/sanitize-html";

const INVOICE_LOGO_URL = "https://i.imgur.com/gqhMFu0.png";

export interface PdfInvoiceData {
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
  insuranceFee?: number;
  customFeeLabel?: string;
  customFeeAmount?: number;
  grandTotal: number;
  dp: number;
  cashback: number;
  sisa: number;
  status: string;
}

export interface PdfStoreSettings {
  storeName: string;
  address: string;
  contact: string;
  email: string;
  brandColor: string;
  paymentInfo: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [30, 58, 95];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
    ? [30, 58, 95]
    : [r, g, b];
}

async function loadLogoDataUrl(
  url: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL("image/png"),
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// Generates a vector, selectable-text A4 PDF invoice.
export async function downloadInvoicePdf(
  invoice: PdfInvoiceData,
  store: PdfStoreSettings,
  showSku: boolean
) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const brandRgb = hexToRgb(store.brandColor || "#2A2B2D");
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;

  // Store header (left): Logo replacing store name text
  const logo = await loadLogoDataUrl(INVOICE_LOGO_URL);
  let leftY = 24;
  if (logo && logo.width > 0 && logo.height > 0) {
    const targetH = 11;
    const targetW = (logo.width / logo.height) * targetH;
    doc.addImage(logo.dataUrl, "PNG", margin, 12, targetW, targetH);
    leftY = 27;
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
    doc.text((store.storeName || "ALISAN STORE").toUpperCase(), margin, 18);
    leftY = 24;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  if (store.address) {
    const addrLines = doc.splitTextToSize(store.address, 95);
    doc.text(addrLines, margin, leftY);
    leftY += addrLines.length * 4.2;
  }
  if (store.contact) {
    doc.text(store.contact, margin, leftY);
    leftY += 4.2;
  }

  // Invoice title & metadata (right)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text("INVOICE", pageWidth - margin, 19, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(40, 40, 40);
  doc.text(`No. ${invoice.invoiceNo || "DRAFT"}`, pageWidth - margin, 26, {
    align: "right",
  });
  doc.text(
    `Tanggal: ${formatDateID(invoice.date)}`,
    pageWidth - margin,
    31,
    { align: "right" }
  );

  // Customer block
  const custStartY = Math.max(leftY + 5, 42);
  const custLines = invoice.customerAddress
    ? doc.splitTextToSize(invoice.customerAddress, pageWidth - margin * 2 - 5)
    : [];
  const custBlockHeight =
    9 +
    (invoice.customerPhone ? 4.5 : 0) +
    (custLines.length > 0 ? custLines.length * 4.2 : 0) +
    1;

  doc.setDrawColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.setLineWidth(0.9);
  doc.line(margin, custStartY, margin, custStartY + custBlockHeight);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 100);
  doc.text("Tagihan Kepada:", margin + 3, custStartY + 3.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(20, 20, 20);
  doc.text(invoice.customerName, margin + 3, custStartY + 8.5);

  let custY = custStartY + 13;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  if (invoice.customerPhone) {
    doc.text(invoice.customerPhone, margin + 3, custY);
    custY += 4.5;
  }
  if (custLines.length > 0) {
    doc.text(custLines, margin + 3, custY);
  }

  // Items table: Disamakan persis dengan Web Preview (SKU jika aktif, DESKRIPSI, QTY, HARGA, JUMLAH)
  const headRow = [
    ...(showSku ? [{ content: "SKU", styles: { halign: "center" as const } }] : []),
    { content: "DESKRIPSI", styles: { halign: "left" as const } },
    { content: "QTY", styles: { halign: "center" as const } },
    { content: "HARGA", styles: { halign: "right" as const } },
    { content: "JUMLAH", styles: { halign: "right" as const } },
  ];

  const bodyRows = invoice.itemsJson.map((item) => {
    const isOffer =
      item.discountType === "offer_price" &&
      item.offerPrice !== undefined &&
      item.offerPrice > 0;
    // Jika harga penawaran: kolom HARGA langsung mengikut harga penawaran
    const unitPrice = isOffer ? item.offerPrice! : item.price;

    let desc = item.name;
    if (item.size) {
      desc += `\nUkuran: ${item.size}`;
    }
    if (!isOffer && item.discPrc > 0) {
      desc += `\nDiskon: ${item.discPrc}%`;
    }

    const row: string[] = [];
    if (showSku) row.push(item.sku || "-");
    row.push(
      desc,
      `${item.qty} ${item.uom}`,
      formatRupiah(unitPrice),
      formatRupiah(item.total)
    );
    return row;
  });

  autoTable(doc, {
    startY: custStartY + custBlockHeight + 6,
    head: [headRow],
    body: bodyRows,
    theme: "grid",
    margin: { left: margin, right: margin },
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 2.8,
      textColor: [30, 30, 30],
      lineColor: [209, 213, 219],
      lineWidth: 0.25,
      valign: "middle",
    },
    headStyles: {
      fillColor: brandRgb,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      lineColor: [209, 213, 219],
      lineWidth: 0.25,
    },
    columnStyles: {
      ...(showSku
        ? {
            0: { halign: "center", cellWidth: 28 },
            1: { halign: "left" },
            2: { halign: "center", cellWidth: 20 },
            3: { halign: "right", cellWidth: 32 },
            4: { halign: "right", cellWidth: 34, fontStyle: "bold" },
          }
        : {
            0: { halign: "left" },
            1: { halign: "center", cellWidth: 22 },
            2: { halign: "right", cellWidth: 34 },
            3: { halign: "right", cellWidth: 36, fontStyle: "bold" },
          }),
    },
    didParseCell(data) {
      if (data.section === "head") {
        const colIdx = data.column.index;
        if (showSku) {
          if (colIdx === 0 || colIdx === 2) {
            data.cell.styles.halign = "center";
          } else if (colIdx === 3 || colIdx === 4) {
            data.cell.styles.halign = "right";
          } else {
            data.cell.styles.halign = "left";
          }
        } else {
          if (colIdx === 1) {
            data.cell.styles.halign = "center";
          } else if (colIdx === 2 || colIdx === 3) {
            data.cell.styles.halign = "right";
          } else {
            data.cell.styles.halign = "left";
          }
        }
      }
    },
  });

  const finalTableY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || custStartY + 40;

  // Totals summary (disamakan persis dengan web preview)
  const summaryRows: [string, string][] = [
    ["Subtotal", formatRupiah(invoice.subtotal)],
  ];
  if (invoice.discountTotal > 0) {
    summaryRows.push(["Diskon Item", `-${formatRupiah(invoice.discountTotal)}`]);
  }
  if (invoice.globalDiscount > 0) {
    summaryRows.push(["Diskon Khusus", `-${formatRupiah(invoice.globalDiscount)}`]);
  }
  if (invoice.shippingCost > 0) {
    const shipLabel = invoice.shippingMethod
      ? `Ongkir (${invoice.shippingMethod})`
      : "Ongkos Kirim";
    summaryRows.push([shipLabel, formatRupiah(invoice.shippingCost)]);
  }
  if (invoice.insuranceFee && invoice.insuranceFee > 0) {
    summaryRows.push(["Asuransi Pengiriman", formatRupiah(invoice.insuranceFee)]);
  }
  if (invoice.customFeeAmount && invoice.customFeeAmount > 0) {
    const customLabel = invoice.customFeeLabel?.trim() || "Biaya Tambahan";
    summaryRows.push([customLabel, formatRupiah(invoice.customFeeAmount)]);
  }
  summaryRows.push(["GRAND TOTAL", formatRupiah(invoice.grandTotal)]);
  if (invoice.dp > 0) {
    summaryRows.push(["DP Masuk", formatRupiah(invoice.dp)]);
  }
  if (invoice.cashback > 0) {
    summaryRows.push(["Cashback", formatRupiah(invoice.cashback)]);
  }
  if (invoice.dp > 0 || invoice.cashback > 0) {
    summaryRows.push(["SISA KEKURANGAN", formatRupiah(invoice.sisa)]);
  }

  autoTable(doc, {
    startY: finalTableY + 4,
    body: summaryRows,
    margin: { left: pageWidth - margin - 78, right: margin },
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 1.5,
      textColor: [55, 65, 81],
    },
    columnStyles: {
      0: { fontStyle: "normal", halign: "left" },
      1: { halign: "right", fontStyle: "normal" },
    },
    didParseCell(data) {
      const label = Array.isArray(data.row.raw)
        ? String(data.row.raw[0] || "")
        : "";
      if (label === "Diskon Item" || label === "Diskon Khusus") {
        data.cell.styles.textColor = [190, 18, 60];
      }
      if (label === "GRAND TOTAL") {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fontSize = 9.5;
        data.cell.styles.textColor = [17, 24, 39];
      }
      if (label === "SISA KEKURANGAN") {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fontSize = 9.5;
        data.cell.styles.textColor = [190, 18, 60];
      }
    },
    didDrawCell(data) {
      const label = Array.isArray(data.row.raw)
        ? String(data.row.raw[0] || "")
        : "";
      if (label === "GRAND TOTAL" || label === "SISA KEKURANGAN") {
        doc.setDrawColor(209, 213, 219);
        doc.setLineWidth(0.3);
        doc.line(
          data.cell.x,
          data.cell.y,
          data.cell.x + data.cell.width,
          data.cell.y
        );
      }
    },
  });

  const summaryEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || finalTableY + 30;

  // Pembatas horizontal sebelum Payment info / disclaimer footer
  if (store.paymentInfo) {
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.4);
    doc.line(margin, summaryEndY + 6, pageWidth - margin, summaryEndY + 6);

    renderRichFooterPdf(
      doc,
      store.paymentInfo,
      margin,
      summaryEndY + 12,
      pageWidth - margin * 2
    );
  }

  const safeCust = invoice.customerName.replace(/[^a-zA-Z0-9\s-_]/g, "").trim();
  const filename = `${invoice.invoiceNo || "DRAFT"}${safeCust ? ` - ${safeCust}` : ""}.pdf`;
  doc.save(filename);
}

interface RichSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: [number, number, number];
}

function parseCssColor(raw: string | null | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!raw) return fallback;
  const val = raw.trim();
  if (val.startsWith("#")) {
    return hexToRgb(val);
  }
  const rgbMatch = val.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return [
      Number(rgbMatch[1]) || 0,
      Number(rgbMatch[2]) || 0,
      Number(rgbMatch[3]) || 0,
    ];
  }
  return fallback;
}

function renderRichFooterPdf(
  doc: jsPDF,
  rawHtml: string,
  startX: number,
  startY: number,
  maxWidth: number
) {
  const cleanHtml = sanitizeRichHtml(rawHtml).trim();
  if (!cleanHtml) return;

  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${cleanHtml}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return;

  const defaultColor: [number, number, number] = [80, 80, 80];
  const lines: RichSegment[][] = [[]];

  function pushNewLine() {
    lines.push([]);
  }

  function walk(
    node: Node,
    style: { bold: boolean; italic: boolean; underline: boolean; color: [number, number, number] },
    listState?: { ordered: boolean; index: number }
  ) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || "";
      if (!text) return;
      const parts = text.split(/\r?\n/);
      parts.forEach((part, idx) => {
        if (idx > 0) pushNewLine();
        if (part) {
          lines[lines.length - 1].push({ text: part, ...style });
        }
      });
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === "br") {
      pushNewLine();
      return;
    }

    const nextStyle = { ...style };
    if (tag === "b" || tag === "strong" || el.style.fontWeight === "bold" || Number(el.style.fontWeight) >= 600) {
      nextStyle.bold = true;
    }
    if (tag === "i" || tag === "em" || el.style.fontStyle === "italic") {
      nextStyle.italic = true;
    }
    if (tag === "u" || el.style.textDecoration.includes("underline")) {
      nextStyle.underline = true;
    }
    const colorAttr = el.style.color || el.getAttribute("color");
    if (colorAttr) {
      nextStyle.color = parseCssColor(colorAttr, nextStyle.color);
    }

    const isBlock = tag === "p" || tag === "div";
    if (isBlock && lines[lines.length - 1].length > 0) {
      pushNewLine();
    }

    if (tag === "ul" || tag === "ol") {
      if (lines[lines.length - 1].length > 0) pushNewLine();
      let itemIdx = 1;
      Array.from(el.children).forEach((child) => {
        walk(child, nextStyle, { ordered: tag === "ol", index: itemIdx++ });
      });
      if (lines[lines.length - 1].length > 0) pushNewLine();
      return;
    }

    if (tag === "li") {
      if (lines[lines.length - 1].length > 0) pushNewLine();
      const bullet = listState?.ordered ? `${listState.index}. ` : "• ";
      lines[lines.length - 1].push({ text: bullet, ...nextStyle });
      Array.from(el.childNodes).forEach((child) => walk(child, nextStyle));
      pushNewLine();
      return;
    }

    Array.from(el.childNodes).forEach((child) => walk(child, nextStyle, listState));

    if (isBlock && lines[lines.length - 1].length > 0) {
      pushNewLine();
    }
  }

  walk(root, { bold: false, italic: false, underline: false, color: defaultColor });

  // Trim trailing empty lines
  while (lines.length > 0 && lines[lines.length - 1].length === 0) {
    lines.pop();
  }
  if (lines.length === 0) return;

  doc.setFontSize(8.5);
  const lineHeight = 4.2;
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = startY;

  function setFontFor(seg: RichSegment) {
    const fontStyle =
      seg.bold && seg.italic
        ? "bolditalic"
        : seg.bold
          ? "bold"
          : seg.italic
            ? "italic"
            : "normal";
    doc.setFont("helvetica", fontStyle);
  }

  for (const line of lines) {
    if (line.length === 0) {
      y += lineHeight * 0.7;
      continue;
    }

    // Wrap segments by word tokens
    let x = startX;
    for (const seg of line) {
      setFontFor(seg);
      doc.setTextColor(seg.color[0], seg.color[1], seg.color[2]);

      const tokens = seg.text.split(/(\s+)/);
      for (const token of tokens) {
        if (!token) continue;
        const w = doc.getTextWidth(token);
        if (x + w > startX + maxWidth && x > startX && token.trim() !== "") {
          y += lineHeight;
          x = startX;
          if (y > pageHeight - 15) {
            doc.addPage();
            y = 15;
          }
        }
        if (x === startX && token.trim() === "") continue;

        doc.text(token, x, y);
        if (seg.underline && token.trim() !== "") {
          doc.setDrawColor(seg.color[0], seg.color[1], seg.color[2]);
          doc.setLineWidth(0.2);
          doc.line(x, y + 0.6, x + w, y + 0.6);
        }
        x += w;
      }
    }

    y += lineHeight;
    if (y > pageHeight - 15) {
      doc.addPage();
      y = 15;
    }
  }
}
