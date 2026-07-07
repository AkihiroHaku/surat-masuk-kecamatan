"use client";

import { useRef, useState, useCallback } from "react";
import {
  AlertCircle, CheckCircle2, FileText, RefreshCw,
  Trash2, UploadCloud, X, Layers, ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { LetterCategory, LetterPriority, LetterStatus } from "@/types";

// ─── Types ────────────────────────────────────────────────────────────────────

type FileStatus = "pending" | "uploading" | "success" | "error";

type BatchFile = {
  id: string;
  file: File;
  kategori: LetterCategory;
  prioritas: LetterPriority;
  status: FileStatus;
  errorMsg?: string;
  resultId?: string;
  manuallyEdited: boolean;
};

type GlobalMeta = {
  tanggal_diterima: string;
  kategori: LetterCategory;
  prioritas: LetterPriority;
  status: LetterStatus;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const KATEGORI_OPTIONS: LetterCategory[] = ["Dinas", "Undangan", "Permohonan", "Pemberitahuan", "Internal"];
const PRIORITAS_OPTIONS: LetterPriority[] = ["Normal", "Penting", "Sangat Penting"];
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_FILE_SIZE_MB = 10;
const CONCURRENCY = 5;

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusBadge(s: FileStatus) {
  switch (s) {
    case "pending":   return <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">Menunggu</span>;
    case "uploading": return <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700 animate-pulse">Mengupload…</span>;
    case "success":   return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3 w-3" />Berhasil</span>;
    case "error":     return <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700"><AlertCircle className="h-3 w-3" />Gagal</span>;
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function BatchUploadForm() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState<BatchFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadDone, setUploadDone] = useState(false);
  const [globalMeta, setGlobalMeta] = useState<GlobalMeta>({
    tanggal_diterima: new Date().toISOString().slice(0, 10),
    kategori: "Dinas",
    prioritas: "Normal",
    status: "Baru",
  });

  // Stats
  const total   = files.length;
  const success = files.filter(f => f.status === "success").length;
  const failed  = files.filter(f => f.status === "error").length;
  const pending = files.filter(f => f.status === "pending").length;
  const uploading = files.filter(f => f.status === "uploading").length;
  const progress = total > 0 ? Math.round(((success + failed) / total) * 100) : 0;

  // ── File adding ───────────────────────────────────────────────────────────

  const addFiles = useCallback((incoming: File[]) => {
    const valid: BatchFile[] = [];
    const errors: string[] = [];

    for (const f of incoming) {
      if (!ALLOWED_TYPES.includes(f.type)) {
        errors.push(`${f.name}: Tipe tidak didukung (hanya PDF, JPG, PNG)`);
        continue;
      }
      if (f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        errors.push(`${f.name}: Ukuran melebihi ${MAX_FILE_SIZE_MB} MB`);
        continue;
      }
      valid.push({
        id: crypto.randomUUID(),
        file: f,
        kategori: globalMeta.kategori,
        prioritas: globalMeta.prioritas,
        status: "pending",
        manuallyEdited: false,
      });
    }

    if (errors.length) alert("File ditolak:\n" + errors.join("\n"));
    setFiles(prev => [...prev, ...valid]);
    setUploadDone(false);
  }, [globalMeta.kategori, globalMeta.prioritas]);

  // ── Drag & drop ───────────────────────────────────────────────────────────

  function onDragEnter(e: React.DragEvent) { e.preventDefault(); setIsDragging(true); }
  function onDragOver(e: React.DragEvent)  { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setIsDragging(true); }
  function onDragLeave(e: React.DragEvent) {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false);
  }
  function onDrop(e: React.DragEvent) {
    e.preventDefault(); setIsDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  }

  // ── Global meta changes ───────────────────────────────────────────────────

  function updateGlobalMeta<K extends keyof GlobalMeta>(key: K, val: GlobalMeta[K]) {
    setGlobalMeta(prev => ({ ...prev, [key]: val }));
    // Apply to files not manually edited
    if (key === "kategori" || key === "prioritas") {
      setFiles(prev => prev.map(f =>
        !f.manuallyEdited ? { ...f, [key]: val } : f
      ));
    }
  }

  // ── Per-file meta edit ────────────────────────────────────────────────────

  function updateFile(id: string, patch: Partial<BatchFile>) {
    setFiles(prev => prev.map(f => f.id === id ? { ...f, ...patch, manuallyEdited: true } : f));
  }

  function removeFile(id: string) {
    setFiles(prev => prev.filter(f => f.id !== id));
  }

  // ── Upload logic ─────────────────────────────────────────────────────────

  async function uploadOne(bf: BatchFile) {
    setFiles(prev => prev.map(f => f.id === bf.id ? { ...f, status: "uploading" } : f));

    const formData = new FormData();
    formData.append("file", bf.file);
    formData.append("meta", JSON.stringify({
      tanggal_diterima: globalMeta.tanggal_diterima,
      kategori: bf.kategori,
      prioritas: bf.prioritas,
      status: globalMeta.status,
      perihal: bf.file.name.replace(/\.[^.]+$/, ""),
    }));

    try {
      const res = await fetch("/api/batch-upload", { method: "POST", body: formData });
      const json = await res.json() as { data?: { id: string }; message?: string };
      if (!res.ok) throw new Error(json.message ?? "Upload gagal");
      setFiles(prev => prev.map(f =>
        f.id === bf.id ? { ...f, status: "success", resultId: json.data?.id } : f
      ));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload gagal";
      setFiles(prev => prev.map(f => f.id === bf.id ? { ...f, status: "error", errorMsg: msg } : f));
    }
  }

  async function runUpload(targets: BatchFile[]) {
    setIsUploading(true);
    setUploadDone(false);

    // Reset targets to pending
    const ids = new Set(targets.map(f => f.id));
    setFiles(prev => prev.map(f => ids.has(f.id) ? { ...f, status: "pending", errorMsg: undefined } : f));

    // Upload with concurrency limit using Promise.allSettled in chunks
    for (let i = 0; i < targets.length; i += CONCURRENCY) {
      const chunk = targets.slice(i, i + CONCURRENCY);
      await Promise.allSettled(chunk.map(bf => uploadOne(bf)));
    }

    setIsUploading(false);
    setUploadDone(true);
  }

  function handleUploadAll() {
    const targets = files.filter(f => f.status === "pending" || f.status === "error");
    if (!targets.length) return;
    runUpload(targets).catch(console.error);
  }

  function handleRetryFailed() {
    const failed = files.filter(f => f.status === "error");
    if (!failed.length) return;
    runUpload(failed).catch(console.error);
  }

  function handleReset() {
    setFiles([]);
    setUploadDone(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6">

      {/* ── Drop Zone ─────────────────────────────────────────────────── */}
      <div
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        className={[
          "relative flex flex-col items-center justify-center gap-4 rounded-3xl border-2 border-dashed p-12 text-center transition-all duration-200 select-none",
          isUploading ? "cursor-not-allowed opacity-60" : "cursor-pointer",
          isDragging
            ? "border-primary bg-primary/5 scale-[1.01] shadow-xl shadow-primary/10"
            : "border-primary/25 bg-white hover:border-primary/50 hover:bg-primary/[0.02]",
        ].join(" ")}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png"
          className="hidden"
          onChange={e => addFiles(Array.from(e.target.files ?? []))}
          disabled={isUploading}
        />

        <div className={[
          "rounded-3xl p-5 transition-all",
          isDragging ? "bg-primary text-white scale-110" : "bg-primary/10 text-primary",
        ].join(" ")}>
          <UploadCloud className="h-10 w-10" />
        </div>

        <div>
          <p className="text-lg font-semibold text-slate-800">
            {isDragging ? "Lepaskan file di sini" : "Seret & lepas file surat"}
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            PDF, JPG, PNG · Banyak file sekaligus · Maks {MAX_FILE_SIZE_MB} MB per file
          </p>
        </div>

        <Button type="button" variant="outline" size="lg" disabled={isUploading}
          onClick={e => { e.stopPropagation(); fileInputRef.current?.click(); }}>
          <Layers className="mr-2 h-4 w-4" />
          Pilih Banyak File
        </Button>

        {total > 0 && (
          <div className="absolute right-4 top-4 rounded-2xl bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow">
            {total} file dipilih
          </div>
        )}
      </div>

      {/* ── Global Metadata Panel ─────────────────────────────────────── */}
      {total > 0 && (
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <ChevronDown className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-slate-800">Metadata Global</h3>
            <span className="ml-1 text-xs text-muted-foreground">(berlaku untuk semua file yang belum diedit manual)</span>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              Tanggal Diterima
              <Input
                type="date"
                value={globalMeta.tanggal_diterima}
                onChange={e => updateGlobalMeta("tanggal_diterima", e.target.value)}
                disabled={isUploading}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              Kategori Default
              <Select value={globalMeta.kategori}
                onChange={e => updateGlobalMeta("kategori", e.target.value as LetterCategory)}
                disabled={isUploading}>
                {KATEGORI_OPTIONS.map(k => <option key={k} value={k}>{k}</option>)}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              Prioritas Default
              <Select value={globalMeta.prioritas}
                onChange={e => updateGlobalMeta("prioritas", e.target.value as LetterPriority)}
                disabled={isUploading}>
                {PRIORITAS_OPTIONS.map(p => <option key={p} value={p}>{p}</option>)}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              Status Default
              <Select value={globalMeta.status}
                onChange={e => updateGlobalMeta("status", e.target.value as LetterStatus)}
                disabled={isUploading}>
                <option value="Baru">Baru</option>
                <option value="Diproses">Diproses</option>
                <option value="Selesai">Selesai</option>
              </Select>
            </label>
          </div>
        </Card>
      )}

      {/* ── File List Table ───────────────────────────────────────────── */}
      {total > 0 && (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-3">
              <FileText className="h-5 w-5 text-primary" />
              <span className="font-semibold text-slate-800">{total} File Siap Upload</span>
            </div>
            <button
              type="button"
              onClick={handleReset}
              disabled={isUploading}
              className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-500 transition hover:bg-red-50 disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" /> Reset Semua
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-slate-50/80">
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Nama File</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Ukuran</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Kategori</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Prioritas</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Status</th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {files.map((bf, idx) => (
                  <tr key={bf.id}
                    className={[
                      "border-b border-border/60 transition-colors",
                      idx % 2 === 0 ? "bg-white" : "bg-slate-50/40",
                      bf.status === "success" ? "bg-emerald-50/40" : "",
                      bf.status === "error" ? "bg-red-50/40" : "",
                    ].join(" ")}
                  >
                    {/* Nama File */}
                    <td className="max-w-[220px] px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="shrink-0 rounded-lg bg-primary/10 p-1.5 text-primary">
                          <FileText className="h-3.5 w-3.5" />
                        </div>
                        <span className="truncate font-medium text-slate-800">{bf.file.name}</span>
                      </div>
                      {bf.errorMsg && (
                        <p className="mt-1 truncate text-xs text-red-500">{bf.errorMsg}</p>
                      )}
                    </td>

                    {/* Ukuran */}
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {formatSize(bf.file.size)}
                    </td>

                    {/* Kategori */}
                    <td className="px-4 py-3">
                      <Select
                        value={bf.kategori}
                        onChange={e => updateFile(bf.id, { kategori: e.target.value as LetterCategory })}
                        disabled={isUploading || bf.status === "success"}
                        className="w-32 text-xs"
                      >
                        {KATEGORI_OPTIONS.map(k => <option key={k} value={k}>{k}</option>)}
                      </Select>
                    </td>

                    {/* Prioritas */}
                    <td className="px-4 py-3">
                      <Select
                        value={bf.prioritas}
                        onChange={e => updateFile(bf.id, { prioritas: e.target.value as LetterPriority })}
                        disabled={isUploading || bf.status === "success"}
                        className="w-32 text-xs"
                      >
                        {PRIORITAS_OPTIONS.map(p => <option key={p} value={p}>{p}</option>)}
                      </Select>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">{statusBadge(bf.status)}</td>

                    {/* Aksi */}
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => removeFile(bf.id)}
                        disabled={isUploading}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500 disabled:opacity-30"
                        title="Hapus file"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ── Progress Bar (saat upload) ────────────────────────────────── */}
      {isUploading && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between text-sm font-medium">
            <span className="text-slate-700">
              Mengupload… {success + failed}/{total} selesai
            </span>
            <span className="text-primary font-semibold">{progress}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-blue-400 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2.5 flex gap-4 text-xs text-muted-foreground">
            <span className="text-emerald-600 font-medium">{success} berhasil</span>
            <span className="text-red-500 font-medium">{failed} gagal</span>
            <span>{uploading} sedang upload</span>
            <span>{pending} menunggu</span>
          </div>
        </Card>
      )}

      {/* ── Summary setelah selesai ───────────────────────────────────── */}
      {uploadDone && !isUploading && (
        <Card className={[
          "p-5 border-l-4",
          failed > 0 ? "border-l-red-400 bg-red-50/50" : "border-l-emerald-400 bg-emerald-50/50",
        ].join(" ")}>
          <div className="flex items-start gap-3">
            {failed > 0
              ? <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />}
            <div className="flex-1">
              <p className="font-semibold text-slate-800">
                {failed > 0
                  ? `Upload selesai dengan ${failed} error`
                  : "Semua file berhasil diupload!"}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {success}/{total} surat berhasil disimpan ke database.
              </p>

              {/* Error list */}
              {failed > 0 && (
                <ul className="mt-3 space-y-1">
                  {files.filter(f => f.status === "error").map(f => (
                    <li key={f.id} className="flex items-start gap-2 text-xs text-red-600">
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span><strong>{f.file.name}</strong>: {f.errorMsg}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* ── Action Buttons ────────────────────────────────────────────── */}
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            size="lg"
            onClick={handleUploadAll}
            disabled={isUploading || (pending === 0 && failed === 0)}
            className="min-w-[180px] bg-gradient-to-r from-primary to-blue-500 font-semibold shadow-lg shadow-primary/20 hover:from-primary/90 hover:to-blue-500/90"
          >
            {isUploading ? (
              <><RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Mengupload {progress}%</>
            ) : (
              <><UploadCloud className="mr-2 h-4 w-4" /> Upload {pending} File</>
            )}
          </Button>

          {uploadDone && failed > 0 && (
            <Button type="button" variant="outline" size="lg" onClick={handleRetryFailed}
              disabled={isUploading}>
              <RefreshCw className="mr-2 h-4 w-4" /> Coba Ulang {failed} File Gagal
            </Button>
          )}

          {uploadDone && failed === 0 && (
            <Button type="button" variant="outline" size="lg" onClick={handleReset}>
              <Layers className="mr-2 h-4 w-4" /> Upload Batch Baru
            </Button>
          )}
        </div>
      )}

      {/* ── Empty State ───────────────────────────────────────────────── */}
      {total === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-white/60 py-16 text-center">
          <div className="rounded-3xl bg-slate-100 p-5 text-slate-400">
            <Layers className="h-10 w-10" />
          </div>
          <p className="text-base font-medium text-slate-600">Belum ada file dipilih</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            Seret file ke area upload di atas, atau klik tombol "Pilih Banyak File" untuk memulai.
          </p>
        </div>
      )}
    </div>
  );
}
