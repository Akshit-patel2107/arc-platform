import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/sqlite";
import type { QualityPassportRecord } from "@/lib/db/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT qp.*, w.name as workspace_name
       FROM quality_passports qp
       JOIN workspaces w ON w.id = qp.workspace_id
       WHERE qp.share_token = ? AND qp.is_public = 1`
    )
    .get(token) as (QualityPassportRecord & { workspace_name: string }) | undefined;

  if (!row) {
    return NextResponse.json(
      { error: "Quality Passport not found or sharing is disabled." },
      { status: 404 }
    );
  }

  return NextResponse.json({ passport: row });
}
