import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(
  value: string | Date,
  options?: Intl.DateTimeFormatOptions,
) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    ...options,
  }).format(date);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Map nama bulan Indonesia → nomor bulan (1-indexed) */
const BULAN_ID: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4,
  mei: 5, juni: 6, juli: 7, agustus: 8,
  september: 9, oktober: 10, november: 11, desember: 12,
};

/**
 * Normalkan berbagai format tanggal ke ISO YYYY-MM-DD.
 *
 * Contoh input yang didukung:
 *   "21 Agustus 2025"  → "2025-08-21"
 *   "2025-08-21"       → "2025-08-21"   (sudah ISO, tidak diubah)
 *   new Date(...)      → "2025-08-21"
 *   ""  / null / undefined → null       (fallback aman, tidak crash)
 */
export function toIsoDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;

  // Jika sudah Date object
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }

  const raw = value.trim();

  // Sudah format ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  // Format "DD Bulan YYYY" atau "D Bulan YYYY"
  const idMatch = raw.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (idMatch) {
    const day   = parseInt(idMatch[1], 10);
    const bulan = idMatch[2].toLowerCase();
    const year  = parseInt(idMatch[3], 10);
    const month = BULAN_ID[bulan];

    if (month && day >= 1 && day <= 31 && year > 1900) {
      const mm = String(month).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      return `${year}-${mm}-${dd}`;
    }
  }

  // Fallback: coba parse dengan JS Date (support format lain, e.g. "Aug 21 2025")
  const fallback = new Date(raw);
  if (!isNaN(fallback.getTime())) {
    return fallback.toISOString().slice(0, 10);
  }

  console.warn("[toIsoDate] Gagal parse tanggal:", raw);
  return null;
}
