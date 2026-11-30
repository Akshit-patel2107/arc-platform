import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, WORKSPACE_COOKIE_NAME } from "@/lib/auth/session";
import { mapSupabaseAuthError } from "@/lib/auth/validation";
import {
  createSupabaseServerClient,
  provisionOrLinkSupabaseUser,
} from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const oauthError = url.searchParams.get("error");
  const oauthDesc = url.searchParams.get("error_description");
  const rawNext = url.searchParams.get("next") ?? "/dashboard";
  const safeNext =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";

  if (oauthError) {
    const friendly = mapSupabaseAuthError(
      new Error(oauthDesc || oauthError)
    );
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(friendly)}`, url.origin)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent("Missing OAuth authorization code.")}`,
        url.origin
      )
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent("Supabase Auth is not configured.")}`,
        url.origin
      )
    );
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    const msg = mapSupabaseAuthError(error ?? new Error("OAuth verification failed."));
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(msg)}`, url.origin)
    );
  }

  try {
    const ip = req.headers.get("x-forwarded-for") ?? "oauth";
    const provisioned = provisionOrLinkSupabaseUser({
      supabaseUser: data.user,
      ipAddress: ip,
    });

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      url.protocol === "https:";

    const response = NextResponse.redirect(new URL(safeNext, url.origin));
    response.cookies.set(SESSION_COOKIE_NAME, provisioned.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    response.cookies.set(WORKSPACE_COOKIE_NAME, provisioned.workspaceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (err) {
    const msg = mapSupabaseAuthError(err);
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(msg)}`, url.origin)
    );
  }
}
