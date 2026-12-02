import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC_PATHS = [
  "/login",
  "/lupa-password",
  "/api/auth/login",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/health",
  "/api/integrations/pos/webhook",
  "/api/integrations/pos/events",
  "/api/telegram/webhook",
  "/api/cron/telegram-attendance",
  "/api/cron/pos-sync",
];

function getSecret() {
  return new TextEncoder().encode(process.env.JWT_SECRET ?? "kantorin-super-app-dev-secret-change-in-production");
}

function noStoreHeaders(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  response.headers.set("Surrogate-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

function isStaticAsset(pathname: string) {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/offline.html" ||
    /\.(png|jpg|jpeg|svg|ico|webp|gif)$/i.test(pathname)
  );
}

async function verifyToken(token: string) {
  return jwtVerify(token, getSecret());
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isStaticAsset(pathname)) {
    return NextResponse.next();
  }

  if (pathname === "/api/mcp") {
    return noStoreHeaders(NextResponse.next());
  }

  const token = request.cookies.get("kantorin_session")?.value;

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    // Tidak dialihkan ke /dashboard di sini: token bisa sah tapi sudah dicabut (cek DB di getSession),
    // yang akan memantul balik ke /login. Halaman login sendiri mengecek /api/auth/session.
    return noStoreHeaders(NextResponse.next());
  }

  if (!token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  try {
    const { payload } = await verifyToken(token);

    // Wajib ganti password: hanya /api/auth/* (sesi, ganti password, logout) yang boleh dipakai
    if (payload.mc === true && pathname.startsWith("/api/") && !pathname.startsWith("/api/auth/")) {
      return noStoreHeaders(
        NextResponse.json(
          { error: "Ganti password Anda terlebih dahulu", code: "MUST_CHANGE_PASSWORD" },
          { status: 403 }
        )
      );
    }

    if (pathname === "/") {
      return noStoreHeaders(NextResponse.redirect(new URL("/dashboard", request.url)));
    }

    return noStoreHeaders(NextResponse.next());
  } catch {
    const response = pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      : NextResponse.redirect(new URL("/login", request.url));
    response.cookies.delete("kantorin_session");
    return noStoreHeaders(response);
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
