import { NextResponse } from "next/server";
import { verifySession } from "@/services/users";
import { storeLetterFile } from "@/services/storage";

export async function POST(request: Request) {
  await verifySession("admin");
  const formData = await request.formData();
  const file = formData.get("file");
  const nomorSurat = String(formData.get("nomor_surat") ?? "");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { message: "File surat wajib dipilih." },
      { status: 400 },
    );
  }

  const MAX_SIZE = 10 * 1024 * 1024;
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { message: "Ukuran file maksimal 10 MB." },
      { status: 400 },
    );
  }

  try {
    const stored = await storeLetterFile(file, nomorSurat);
    return NextResponse.json({ data: stored }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload file gagal.";
    console.error("[/api/uploads] storeLetterFile error:", err);
    return NextResponse.json({ message }, { status: 500 });
  }
}
