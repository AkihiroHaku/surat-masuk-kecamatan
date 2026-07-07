import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toIsoDate } from "@/lib/utils";
import type { LetterCategory, LetterPriority, LetterStatus } from "@/types";

export type BatchFileMeta = {
  tanggal_diterima: string;
  kategori: LetterCategory;
  prioritas: LetterPriority;
  status: LetterStatus;
  pengirim?: string;
  instansi_pengirim?: string;
  perihal?: string;
};

type BatchResult = {
  id: string;
  file_name: string;
  file_url: string;
  nomor_agenda: string;
};

/** Simpan file ke storage dengan path YYYY/MM/filename */
async function storeFile(file: File): Promise<{ fileUrl: string; fileName: string; objectPath: string }> {
  const now = new Date();
  const yyyy = now.getFullYear().toString();
  const mm = String(now.getMonth() + 1).padStart(2, "0");

  const ext = file.name.split(".").pop() ?? "pdf";
  const safeName = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9.-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "surat";
  const fileName = `${Date.now()}-${safeName}.${ext}`;
  const objectPath = `${yyyy}/${mm}/${fileName}`;

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const { error } = await supabase.storage
      .from(env.storageBucket)
      .upload(objectPath, bytes, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (error) throw new Error(`Storage error: ${error.message}`);

    const { data } = supabase.storage.from(env.storageBucket).getPublicUrl(objectPath);
    return { fileUrl: data.publicUrl, fileName, objectPath };
  }

  // Fallback: simpan ke public/uploads/YYYY/MM/
  const uploadDir = path.join(process.cwd(), "public", "uploads", yyyy, mm);
  await mkdir(uploadDir, { recursive: true });
  const fullPath = path.join(uploadDir, fileName);
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(fullPath, bytes);
  return { fileUrl: `/uploads/${yyyy}/${mm}/${fileName}`, fileName, objectPath };
}

/** Generate nomor agenda: AGD-YYYY-NNNN */
async function generateNomorAgenda(): Promise<string> {
  const supabase = getSupabaseServerClient();
  const year = new Date().getFullYear();

  if (supabase) {
    const { count } = await supabase
      .from("surat_masuk")
      .select("*", { count: "exact", head: true });
    const seq = (count ?? 0) + 1;
    return `AGD-${year}-${String(seq).padStart(4, "0")}`;
  }

  const { readJsonFile } = await import("@/lib/local-db");
  const letters = await readJsonFile<{ nomor_agenda: string }[]>("letters.json", []);
  return `AGD-${year}-${String(letters.length + 1).padStart(4, "0")}`;
}

/** Upload satu file + insert ke surat_masuk tanpa OCR/AI */
export async function batchStoreAndInsert(
  file: File,
  meta: Record<string, string>,
  userId: string,
): Promise<BatchResult> {
  // 1. Upload file ke storage
  const { fileUrl, fileName } = await storeFile(file);

  // 2. Normalisasi tanggal
  const today = new Date().toISOString().slice(0, 10);
  const tanggalDiterima = toIsoDate(meta.tanggal_diterima) ?? today;

  // 3. Generate nomor agenda
  const nomorAgenda = await generateNomorAgenda();

  // 4. Build row
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const row = {
    id,
    nomor_agenda: nomorAgenda,
    nomor_surat: meta.nomor_surat?.trim() || "-",
    tanggal_surat: tanggalDiterima,
    tanggal_diterima: tanggalDiterima,
    pengirim: meta.pengirim?.trim() || "-",
    instansi_pengirim: meta.instansi_pengirim?.trim() || "-",
    perihal: meta.perihal?.trim() || file.name.replace(/\.[^.]+$/, ""),
    kategori: (meta.kategori as LetterCategory) || "Dinas",
    prioritas: (meta.prioritas as LetterPriority) || "Normal",
    status: (meta.status as LetterStatus) || "Baru",
    ringkasan_ai: "",
    rekomendasi_ai: "",
    disposisi: "Kepada unit terkait untuk ditindaklanjuti.",
    file_url: fileUrl,
    file_name: fileName,
    ocr_text: "",
    created_by: userId,
    created_at: now,
    updated_at: now,
  };

  // 5. Insert ke database
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from("surat_masuk").insert(row);
    if (error) throw new Error(`DB error: ${error.message}`);
  } else {
    // Local fallback — tulis ke JSON
    const { readJsonFile, writeJsonFile } = await import("@/lib/local-db");
    const letters = await readJsonFile<typeof row[]>("letters.json", []);
    letters.unshift(row);
    await writeJsonFile("letters.json", letters);
  }

  return { id, file_name: fileName, file_url: fileUrl, nomor_agenda: nomorAgenda };
}
