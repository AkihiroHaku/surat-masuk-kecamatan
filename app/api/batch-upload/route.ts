import { NextResponse } from "next/server";
import { verifySession } from "@/services/users";
import { batchStoreAndInsert } from "@/services/batch-upload";

export async function POST(request: Request) {
  const session = await verifySession("admin");

  const formData = await request.formData();
  const file = formData.get("file");
  const metaRaw = formData.get("meta");

  if (!(file instanceof File)) {
    return NextResponse.json({ message: "File tidak valid." }, { status: 400 });
  }

  const MAX_SIZE = 10 * 1024 * 1024;
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ message: "Ukuran file maksimal 10 MB." }, { status: 400 });
  }

  if (!metaRaw || typeof metaRaw !== "string") {
    return NextResponse.json({ message: "Metadata tidak ditemukan." }, { status: 400 });
  }

  let meta: Record<string, string>;
  try {
    meta = JSON.parse(metaRaw) as Record<string, string>;
  } catch {
    return NextResponse.json({ message: "Format metadata tidak valid." }, { status: 400 });
  }

  try {
    const result = await batchStoreAndInsert(file, meta, session.id);
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload gagal.";
    console.error("[POST /api/batch-upload] error:", err);
    return NextResponse.json({ message }, { status: 500 });
  }
}
