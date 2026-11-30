import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/sqlite";

export async function GET() {
  try {
    const db = getDb();
    const row = db.prepare("SELECT 1 as ok").get() as { ok: number };
    return NextResponse.json({
      status: row?.ok === 1 ? "healthy" : "degraded",
      storageDriver: process.env.ARC_STORAGE_DRIVER || "local",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
