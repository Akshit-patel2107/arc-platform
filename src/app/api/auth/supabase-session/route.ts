import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SESSION_COOKIE_NAME, WORKSPACE_COOKIE_NAME } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { getSupabaseConfig, isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { provisionOrLinkSupabaseUser } from "@/lib/supabase/server";

export async function POST(req: Request) {
  try {
    if (!isSupabaseAuthConfigured()) {
      return NextResponse.json(
        { error: "Supabase Auth is not configured on the server." },
        { status: 503 }
      );
    }

    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const rl = checkRateLimit(`sb-session:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many authentication requests. Try again shortly." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      accessToken?: string;
      workspaceName?: string;
    };

    if (!body.accessToken) {
      return NextResponse.json(
        { error: "Supabase access token is required." },
        { status: 400 }
      );
    }

    const { url, anonKey } = getSupabaseConfig();
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Server-side cryptographic validation against Supabase Auth
    const { data, error } = await supabase.auth.getUser(body.accessToken);
    if (error || !data.user) {
      return NextResponse.json(
        { error: "Invalid or expired Supabase session token." },
        { status: 401 }
      );
    }

    const provisioned = provisionOrLinkSupabaseUser({
      supabaseUser: data.user,
      workspaceName: body.workspaceName,
      ipAddress: ip,
    });

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.url.startsWith("https://");

    const res = NextResponse.json({
      authenticated: true,
      user: {
        id: provisioned.userId,
        email: provisioned.email,
        fullName: provisioned.fullName,
        photoUrl: provisioned.photoUrl,
        provider: provisioned.provider,
      },
      workspaceId: provisioned.workspaceId,
    });

    res.cookies.set(SESSION_COOKIE_NAME, provisioned.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.set(WORKSPACE_COOKIE_NAME, provisioned.workspaceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 401 });
  }
}
