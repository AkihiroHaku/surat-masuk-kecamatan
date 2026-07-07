declare module "pdfjs-dist/build/pdf" {
  interface PDFPageProxy {
    getViewport(params: { scale: number }): { width: number; height: number };
    render(params: {
      canvasContext: CanvasRenderingContext2D;
      viewport: { width: number; height: number };
    }): { promise: Promise<void> };
    cleanup(): void;
  }

  interface PDFDocumentProxy {
    numPages: number;
    getPage(pageNum: number): Promise<PDFPageProxy>;
    destroy(): Promise<void>;
  }

  interface PDFDocumentLoadingTask {
    promise: Promise<PDFDocumentProxy>;
    destroy(): Promise<void>;
  }

  const pdfjs: {
    GlobalWorkerOptions: { workerSrc: string };
    getDocument(params: { data: Uint8Array }): PDFDocumentLoadingTask;
    version: string;
  };

  export default pdfjs;
}
