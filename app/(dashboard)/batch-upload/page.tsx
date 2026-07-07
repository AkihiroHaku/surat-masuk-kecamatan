import type { Metadata } from "next";
import { Layers } from "lucide-react";
import { BatchUploadForm } from "@/features/batch-upload/batch-upload-form";

export const metadata: Metadata = {
  title: "Batch Upload Surat — SIPERSUM",
  description: "Upload banyak surat sekaligus tanpa OCR/AI. Cepat, stabil, dan cocok untuk operasional kantor.",
};

export default function BatchUploadPage() {
  return (
    <div className="flex flex-col gap-6">
      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-1 rounded-3xl border border-border bg-gradient-to-br from-white via-slate-50/60 to-blue-50/40 p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-primary/10 p-3 text-primary">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">Batch Upload Surat</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Upload banyak surat sekaligus tanpa proses OCR/AI — cepat, stabil, cocok untuk operasional.
            </p>
          </div>
        </div>

        {/* Info badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            "✓ Tanpa OCR / AI",
            "✓ Upload paralel",
            "✓ Storage terorganisir YYYY/MM/",
            "✓ Retry otomatis file gagal",
            "✓ Maks 10 MB per file",
          ].map(t => (
            <span key={t} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 border border-blue-100">
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* ── Form ──────────────────────────────────────────────────────── */}
      <BatchUploadForm />
    </div>
  );
}
