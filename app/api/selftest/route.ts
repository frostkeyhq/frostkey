import { NextResponse } from "next/server";
import { selfTest } from "@/lib/chain/selftest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json(await selfTest(), { headers: { "cache-control": "public, max-age=300" } });
  } catch (e) {
    return NextResponse.json({ pass: false, error: e instanceof Error ? e.message : "self-test failed" }, { status: 500 });
  }
}
