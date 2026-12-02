export type SizeFormatMode = "paired" | "numeric" | "letter";

export interface AlisanSizeOption {
  numeric: string;
  letter: string;
  paired: string;
}

// Official Alisan sizing options using Unicode half-fraction (½) instead of decimals.
export const ALISAN_SIZE_OPTIONS: AlisanSizeOption[] = [
  { numeric: "14", letter: "XS", paired: "14 / XS" },
  { numeric: "14½", letter: "S", paired: "14½ / S" },
  { numeric: "15", letter: "M", paired: "15 / M" },
  { numeric: "15½", letter: "L", paired: "15½ / L" },
  { numeric: "16", letter: "XL", paired: "16 / XL" },
  { numeric: "16½", letter: "2XL", paired: "16½ / 2XL" },
  { numeric: "17", letter: "3XL", paired: "17 / 3XL" },
  { numeric: "17½", letter: "4XL", paired: "17½ / 4XL" },
];

export const ALISAN_NUMERIC_SIZES = ALISAN_SIZE_OPTIONS.map((s) => s.numeric);
export const ALISAN_LETTER_SIZES = ALISAN_SIZE_OPTIONS.map((s) => s.letter);
export const ALISAN_PAIRED_SIZES = ALISAN_SIZE_OPTIONS.map((s) => s.paired);

export function getSizesByMode(mode: SizeFormatMode): string[] {
  if (mode === "numeric") return ALISAN_NUMERIC_SIZES;
  if (mode === "letter") return ALISAN_LETTER_SIZES;
  return ALISAN_PAIRED_SIZES;
}

function normalizeSizeToken(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\.5\b/g, "½")
    .replace(/,5\b/g, "½")
    .replace(/\s*1\/2\b/g, "½")
    .replace(/%/g, "½")
    .replace(/\s+/g, " ");
}

// Match an imported size token (e.g. "16", "15½", "L") against a product's stored size labels.
export function matchAlisanSize(
  inputSize: string,
  availableSizes: string[]
): string | null {
  const norm = normalizeSizeToken(inputSize);
  if (!norm) return null;

  const direct = availableSizes.find((s) => normalizeSizeToken(s) === norm);
  if (direct) return direct;

  const option = ALISAN_SIZE_OPTIONS.find(
    (opt) =>
      normalizeSizeToken(opt.numeric) === norm ||
      normalizeSizeToken(opt.letter) === norm ||
      normalizeSizeToken(opt.paired) === norm
  );
  if (!option) return null;

  const equivalents = [
    normalizeSizeToken(option.paired),
    normalizeSizeToken(option.numeric),
    normalizeSizeToken(option.letter),
  ];
  return (
    availableSizes.find((s) => equivalents.includes(normalizeSizeToken(s))) ||
    null
  );
}

// Sizes 16½ (2XL) through 17½ (4XL) use Jumbo pricing; 14 through 16 use Standard pricing.
export function isJumboSize(sizeLabel: string): boolean {
  const norm = normalizeSizeToken(sizeLabel);
  if (!norm) return false;
  return (
    norm.includes("16½") ||
    norm.includes("17") ||
    norm.includes("2XL") ||
    norm.includes("3XL") ||
    norm.includes("4XL")
  );
}
