// Vault explorer: everything about one Frostkey vault, read from Robinhood Chain (state, keys, token balance, history).
import { createPublicClient, decodeEventLog, formatEther, formatUnits, getAddress, http, isAddress, type Address, type Hex } from "viem";
import { DEPLOY, ERC20_ABI, VAULT_ABI } from "@/lib/chain";
import { config } from "@/lib/studio";

const client = () => createPublicClient({ transport: http(DEPLOY.rpc, { retryCount: 4, retryDelay: 600 }) });
const CLONE = /^0x363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3$/;

export type VaultEvent = { kind: string; block: number; tx: Hex; detail: Record<string, string | boolean> };
export type VaultView = {
  address: Address; isFrostkey: boolean; reason?: string;
  balanceEth?: string; frost?: { ca: string; symbol: string; balance: string } | null;
  nonce?: string; policyVersion?: string; pkHash?: Hex; recoveryKey?: Hex; dataA?: Address; dataB?: Address;
  events?: VaultEvent[]; readAt: string; explorer: string;
};

const cache = new Map<string, { at: number; v: VaultView }>();
export async function readVault(input: string): Promise<VaultView> {
  if (!isAddress(input)) throw new Error("Not an address.");
  const address = getAddress(input);
  const hit = cache.get(address); if (hit && Date.now() - hit.at < 20_000) return hit.v;
  const c = client();
  const base = { address, readAt: new Date().toISOString(), explorer: `${DEPLOY.explorer}/address/${address}` };
  const code = ((await c.getCode({ address })) ?? "0x").toLowerCase();
  const m = CLONE.exec(code);
  if (!m || `0x${m[1]}` !== DEPLOY.implementation!.toLowerCase()) {
    const v: VaultView = { ...base, isFrostkey: false, reason: code === "0x" ? "No contract at this address on Robinhood Chain." : "This contract is not a Frostkey vault (it is not a clone of the verified FrostkeyVault implementation)." };
    cache.set(address, { at: Date.now(), v }); return v;
  }
  const r = (functionName: "nonce" | "policyVersion" | "pkHash" | "recoveryKey" | "dataA" | "dataB") => c.readContract({ address, abi: VAULT_ABI, functionName });
  const [bal, nonce, pv, pkHash, recoveryKey, dataA, dataB] = await Promise.all([c.getBalance({ address }), r("nonce"), r("policyVersion"), r("pkHash"), r("recoveryKey"), r("dataA"), r("dataB")]);
  const ca = config().ca;
  let frost: VaultView["frost"] = null;
  if (ca && isAddress(ca)) {
    try {
      const [b, d, s] = await Promise.all([c.readContract({ address: ca, abi: ERC20_ABI, functionName: "balanceOf", args: [address] }), c.readContract({ address: ca, abi: ERC20_ABI, functionName: "decimals" }), c.readContract({ address: ca, abi: ERC20_ABI, functionName: "symbol" })]);
      frost = { ca, symbol: s, balance: formatUnits(b, d) };
    } catch {}
  }
  const logs = await c.getLogs({ address, fromBlock: BigInt(DEPLOY.block ?? 0), toBlock: "latest" });
  const events: VaultEvent[] = [];
  for (const l of logs) {
    try {
      const e = decodeEventLog({ abi: VAULT_ABI, data: l.data, topics: l.topics });
      const a = e.args as unknown as Record<string, unknown>;
      const detail: Record<string, string | boolean> = {};
      for (const [k, val] of Object.entries(a)) detail[k] = typeof val === "bigint" ? (k === "value" ? `${formatEther(val)} ETH` : val.toString()) : (val as string | boolean);
      events.push({ kind: e.eventName, block: Number(l.blockNumber), tx: l.transactionHash!, detail });
    } catch {}
  }
  events.reverse();
  const v: VaultView = {
    ...base, isFrostkey: true, balanceEth: formatEther(bal), frost, nonce: nonce.toString(), policyVersion: pv.toString(),
    pkHash: pkHash as Hex, recoveryKey: recoveryKey as Hex, dataA: dataA as Address, dataB: dataB as Address, events: events.slice(0, 200),
  };
  cache.set(address, { at: Date.now(), v }); return v;
}
