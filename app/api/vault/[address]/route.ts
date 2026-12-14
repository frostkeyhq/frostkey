import { NextResponse } from "next/server";
import { readVault } from "@/lib/chain/explorer";

export const dynamic = "force-dynamic";

// Public and read-only: one Frostkey vault's live state and history, read from Robinhood Chain.
export async function GET(_: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  try { return NextResponse.json(await readVault(address), { headers: { "cache-control": "public, max-age=20" } }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message.split("\n")[0] : "read failed" }, { status: 400 }); }
}
