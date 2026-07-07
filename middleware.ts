import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Middleware berjalan di Edge Runtime — tidak bisa menggunakan jose (butuh Node.js API).
// Cukup cek keberadaan cookie untuk routing. Verifikasi JWT sesungguhnya
// dilakukan di server-side via verifySession() di setiap API route & server component.

const protectedPrefixes = [
  "/dashboard",
  "/surat",
  "/laporan",
  "/beranda",
  "/tambah-surat",
  "/data-surat",
  "/tindak-lanjut",
  "/pengguna",
];

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtected = protectedPrefixes.some((prefix) =>
    pathname.startsWith(prefix),
  );

  const hasSession = !!request.cookies.get("sipersum_session")?.value;

  if (isProtected && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/login" && hasSession) {
    return NextResponse.redirect(new URL("/beranda", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/surat/:path*",
    "/laporan/:path*",
    "/beranda/:path*",
    "/tambah-surat/:path*",
    "/data-surat/:path*",
    "/tindak-lanjut/:path*",
    "/pengguna/:path*",
    "/login",
  ],
};
