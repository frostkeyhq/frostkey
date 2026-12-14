import { NextResponse } from "next/server";
import { detect, scanBtc, scanEvm } from "@/lib/engine/scanner";

export const dynamic = "force-dynamic";

// Simple per-IP limit so nobody can burn the public RPCs (and get this server's IP banned).
const WINDOW_MS = 60_000, MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now); hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW_MS) hits.delete(k);
  return recent.length > MAX_PER_WINDOW;
}

// v2 batch: up to 10 addresses per request, each counts toward the same per-IP limit.
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  let list: string[] = [];
  try { const j = await req.json(); list = Array.isArray(j?.addresses) ? j.addresses.map((a: unknown) => String(a).trim()).filter(Boolean) : []; } catch {}
  list = [...new Set(list)];
  if (!list.length) return NextResponse.json({ error: "Send { addresses: [...] }." }, { status: 400 });
  if (list.length > 10) return NextResponse.json({ error: "At most 10 addresses per batch." }, { status: 400 });
  for (let i = 0; i < list.length; i++) if (limited(ip)) return NextResponse.json({ error: "Too many scans from your connection. Wait a minute and try again." }, { status: 429, headers: { "retry-after": "60" } });
  const results = await Promise.all(list.map(async (address) => {
    const kind = detect(address);
    if (!kind) return { address, error: "Not an EVM or Bitcoin address." };
    try { return kind === "evm" ? await scanEvm(address) : await scanBtc(address); } catch { return { address, error: "Scan failed." }; }
  }));
  return NextResponse.json({ results, checkedAt: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
}

export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many scans from your connection. Wait a minute and try again." }, { status: 429, headers: { "retry-after": "60" } });
  const address = new URL(req.url).searchParams.get("address")?.trim() ?? "";
  const kind = detect(address);
  if (!kind) return NextResponse.json({ error: "Enter an EVM address (0x…, 40 hex characters) or a Bitcoin address (1…, 3… or bc1…)." }, { status: 400 });
  const result = kind === "evm" ? await scanEvm(address) : await scanBtc(address);
  return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
}
