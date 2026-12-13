import { NextResponse } from "next/server";
import { vaultProof } from "@/lib/chain/proof";

export const dynamic = "force-dynamic";

// Public and read-only: the deployed vault contracts and the first vault's transactions, read live from Robinhood Chain.
export async function GET() {
  return NextResponse.json(await vaultProof(), { headers: { "cache-control": "public, max-age=60" } });
}
