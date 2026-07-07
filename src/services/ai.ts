import "server-only";
import OpenAI from "openai";
import { env } from "@/lib/env";
import type { LetterCategory, LetterPriority, LetterStatus } from "@/types";

// Lazy init: client hanya dibuat saat pertama kali dipakai (bukan saat build time)
let _client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({
      apiKey: env.openRouterApiKey || "placeholder",
      baseURL: "https://openrouter.ai/api/v1",
    });
  }
  return _client;
}

type ParsedInsight = {
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_diterima: string;
  pengirim: string;
  instansi_pengirim: string;
  perihal: string;
  kategori: LetterCategory;
  prioritas: LetterPriority;
  status: LetterStatus;
  ringkasan_ai: string;
  rekomendasi_ai: string;
  disposisi: string;
  file_url: string;
  file_name: string;
  ocr_text: string;
};

function heuristics(text: string): ParsedInsight {
  const normalized = text.replace(/\s+/g, " ").trim();
  const nomorMatch = normalized.match(/nomor[:\s]+([A-Za-z0-9./-]+)/i);
  const perihalMatch = normalized.match(
    /perihal[:\s]+(.+?)(?=kepada|dengan|$)/i,
  );
  const sender = normalized.match(
    /(dinas|kantor|forum|kecamatan|kelurahan)[^.,\n]*/i,
  )?.[0];

  const kategori: LetterCategory = /undangan/i.test(normalized)
    ? "Undangan"
    : /permohonan/i.test(normalized)
      ? "Permohonan"
      : /pemberitahuan/i.test(normalized)
        ? "Pemberitahuan"
        : /internal/i.test(normalized)
          ? "Internal"
          : "Dinas";

  const prioritas: LetterPriority = /sangat penting|segera|urgent/i.test(
    normalized,
  )
    ? "Sangat Penting"
    : /penting/i.test(normalized)
      ? "Penting"
      : "Normal";

  return {
    nomor_surat: nomorMatch?.[1] ?? "-",
    tanggal_surat: new Date().toISOString().slice(0, 10),
    tanggal_diterima: new Date().toISOString().slice(0, 10),
    pengirim: sender ?? "Belum terdeteksi",
    instansi_pengirim: sender ?? "Belum terdeteksi",
    perihal: perihalMatch?.[1]?.trim() ?? "Perlu review admin",
    kategori,
    prioritas,
    status: "Baru",
    ringkasan_ai:
      normalized.slice(0, 220) ||
      "Konten surat belum terdeteksi sepenuhnya, mohon review manual.",
    rekomendasi_ai:
      "Lakukan validasi manual pada field penting lalu disposisikan ke seksi terkait.",
    disposisi: "Kepada unit terkait untuk ditelaah dan ditindaklanjuti.",
    file_url: "",
    file_name: "",
    ocr_text: normalized,
  };
}

export async function extractLetterInsight(text: string): Promise<ParsedInsight> {
  if (!text.trim()) {
    return heuristics(text);
  }

  // Jika OpenRouter API key tidak ada, gunakan heuristik saja
  if (!env.openRouterApiKey) {
    console.warn("OPENROUTER_API_KEY tidak ditemukan, menggunakan heuristik.");
    return heuristics(text);
  }

  try {
    const SYSTEM_PROMPT = `
Anda adalah AI administrasi surat resmi kecamatan.

Tugas:
1. Membaca teks OCR surat masuk
2. Memahami konteks walaupun OCR berantakan
3. Mengekstrak metadata penting
4. Membuat ringkasan formal dan mudah dipahami
5. Membuat rekomendasi tindak lanjut administratif

ATURAN WAJIB:
- Balas hanya JSON VALID
- Jangan gunakan markdown
- Jangan gunakan \`\`\`
- Jangan tambahkan penjelasan
- Jangan menyalin OCR mentah
- Ringkasan harus natural dan profesional

Kategori hanya boleh:
- Dinas
- Undangan
- Permohonan
- Pemberitahuan
- Internal

Prioritas hanya boleh:
- Normal
- Penting
- Sangat Penting

Format JSON:
{
  "nomor_surat": "",
  "tanggal_surat": "",
  "tanggal_diterima": "",
  "pengirim": "",
  "instansi_pengirim": "",
  "perihal": "",
  "kategori": "",
  "prioritas": "",
  "status": "Baru",
  "ringkasan_ai": "",
  "rekomendasi_ai": "",
  "disposisi": ""
}
`;

    const completion = await getClient().chat.completions.create({
      model: "deepseek/deepseek-chat",
      messages: [
        {
          role: "system",
          content: SYSTEM_PROMPT,
        },
        {
          role: "user",
          content: text.slice(0, 12000),
        },
      ],
      temperature: 0.2,
    });

    const output = completion.choices[0]?.message?.content ?? "{}";

    const cleaned = output
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start === -1 || end === -1) {
      throw new Error("Format JSON tidak ditemukan dalam response AI");
    }

    const safeJson = cleaned.slice(start, end + 1);
    const parsed = JSON.parse(safeJson) as Partial<ParsedInsight>;

    // Merge dengan heuristik sebagai fallback per-field
    const base = heuristics(text);
    return {
      nomor_surat: parsed.nomor_surat || base.nomor_surat,
      tanggal_surat: parsed.tanggal_surat || base.tanggal_surat,
      tanggal_diterima: parsed.tanggal_diterima || base.tanggal_diterima,
      pengirim: parsed.pengirim || base.pengirim,
      instansi_pengirim: parsed.instansi_pengirim || base.instansi_pengirim,
      perihal: parsed.perihal || base.perihal,
      kategori: parsed.kategori || base.kategori,
      prioritas: parsed.prioritas || base.prioritas,
      status: "Baru",
      ringkasan_ai: parsed.ringkasan_ai || base.ringkasan_ai,
      rekomendasi_ai: parsed.rekomendasi_ai || base.rekomendasi_ai,
      disposisi: parsed.disposisi || base.disposisi,
      file_url: "",
      file_name: "",
      ocr_text: text,
    };
  } catch (err) {
    console.error("OpenRouter AI error:", err);
    return heuristics(text);
  }
}
