import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { getSupabaseConfig, isSupabaseAuthConfigured } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const pathname = request.nextUrl.pathname;
  const hasArcCookie = Boolean(request.cookies.get("arc_session")?.value);

  if (isSupabaseAuthConfigured()) {
    const { url, anonKey } = getSupabaseConfig();
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    // Refreshes expired Supabase tokens cleanly
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (pathname.startsWith("/dashboard") && !user && !hasArcCookie) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    if ((pathname === "/login" || pathname === "/register") && user && hasArcCookie) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return response;
  }

  // Fast pre-check when running without Supabase env vars
  if (pathname.startsWith("/dashboard") && !hasArcCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/register", "/auth/callback"],
};
