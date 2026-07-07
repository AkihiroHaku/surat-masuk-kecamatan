import Tesseract from "tesseract.js";

const PDF_OCR_SCALE = 1.8;
const PDF_OCR_MAX_PAGES = 3;

type ProgressHandler = (message: string) => void;

export async function extractTextFromPdfWithOcr(
  file: File,
  onProgress?: ProgressHandler,
) {
  if (typeof window === "undefined") {
    return { text: "", processedPages: 0, totalPages: 0, truncated: false };
  }

  // Dynamic import agar tidak dieksekusi saat SSR di Next.js 15
  // Cloudflare Pages / beberapa bundler tidak selalu expose .default — fallback ke module itu sendiri
  const pdfjsModule = await import("pdfjs-dist/build/pdf");
  const pdfjs = pdfjsModule.default ?? pdfjsModule;

  // Setup worker source – gunakan URL absolut (https:) agar aman di semua lingkungan
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const processedPages = Math.min(totalPages, PDF_OCR_MAX_PAGES);
  const chunks: string[] = [];

  for (let pageNumber = 1; pageNumber <= processedPages; pageNumber += 1) {
    onProgress?.(`Menyiapkan halaman ${pageNumber} dari ${processedPages}...`);

    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: PDF_OCR_SCALE });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    if (!context) {
      throw new Error("Canvas OCR tidak dapat dijalankan di browser ini.");
    }

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({ canvasContext: context, viewport }).promise;

    onProgress?.(`Menjalankan OCR halaman ${pageNumber} dari ${processedPages}...`);

    const result = await Tesseract.recognize(canvas, "ind+eng");
    const text = result.data.text.trim();

    if (text) {
      chunks.push(text);
    }

    page.cleanup();
    canvas.width = 0;
    canvas.height = 0;
  }

  await loadingTask.destroy();

  return {
    text: chunks.join("\n\n").trim(),
    processedPages,
    totalPages,
    truncated: totalPages > processedPages,
  };
}
