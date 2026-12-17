import { NextResponse } from "next/server";
import { ensureDbSchema } from "@/lib/db";

export async function GET() {
  try {
    const db = await ensureDbSchema();
    await db.execute("SELECT 1");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Healthcheck failed:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
