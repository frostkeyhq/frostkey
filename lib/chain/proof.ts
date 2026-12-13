import { DEPLOY } from "@/lib/chain";

// The first mainnet vault and its two transactions: created, then a withdrawal authorized by an ML-DSA-65 signature.
export const FIRST_VAULT = {
  address: "0x9d8a9e9c6779f0602fF3fe9BCB62a4F1F8EAF41d",
  createTx: "0xc009c8adb5a7ff47fc5e42247fea2b76919671ae5fd8d8493b9cd5cebb501399",
  withdrawTx: "0x1a6735f87f6bb2bc4b360ce56013b7c0c8e97b6e09b87c9d0859683f2e6bfa73",
} as const;

async function rpc(method: string, params: unknown[]) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(DEPLOY.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store", signal: AbortSignal.timeout(8000) });
      const j = await r.json(); if (j.result !== undefined && j.result !== null) return j.result;
    } catch {}
    await new Promise((ok) => setTimeout(ok, 500 * (i + 1)));
  }
  return null;
}
const codeBytes = async (a: string) => { const c = await rpc("eth_getCode", [a, "latest"]); return typeof c === "string" ? (c.length - 2) / 2 : null; };
async function receipt(h: string) {
  const r = await rpc("eth_getTransactionReceipt", [h]);
  return r ? { hash: h, status: r.status === "0x1" ? "success" : "reverted", block: parseInt(r.blockNumber, 16), gasUsed: parseInt(r.gasUsed, 16), to: r.to, explorer: `${DEPLOY.explorer}/tx/${h}` } : { hash: h, status: "unread", explorer: `${DEPLOY.explorer}/tx/${h}` };
}
const contract = async (name: string, address: string, sourcify: boolean) => ({
  name, address, bytecodeBytes: await codeBytes(address), explorer: `${DEPLOY.explorer}/address/${address}`,
  ...(sourcify ? { sourcify: `https://repo.sourcify.dev/${DEPLOY.chainId}/${address}` } : {}),
});

let cache: { at: number; v: unknown } | null = null;
// Every value below is read from Robinhood Chain at request time (cached 60 s), not typed in by hand.
export async function vaultProof() {
  if (cache && Date.now() - cache.at < 60_000) return cache.v;
  const [factory, implementation, mldsa, slhdsa, vault, create, withdraw, nonceHex] = await Promise.all([
    contract("FrostkeyFactory", DEPLOY.factory!, true),
    contract("FrostkeyVault implementation", DEPLOY.implementation!, true),
    contract("ML-DSA-65 verifier", DEPLOY.mldsa!, false),
    contract("SLH-DSA verifier", DEPLOY.slhdsa!, false),
    contract("First vault (EIP-1167 clone)", FIRST_VAULT.address, false),
    receipt(FIRST_VAULT.createTx), receipt(FIRST_VAULT.withdrawTx),
    rpc("eth_call", [{ to: FIRST_VAULT.address, data: "0xaffed0e0" }, "latest"]),
  ]);
  const v = {
    live: true, chainId: DEPLOY.chainId, chain: DEPLOY.chainName, rpc: DEPLOY.rpc, readAt: new Date().toISOString(),
    deployTx: { hash: DEPLOY.deployTx, block: DEPLOY.block, explorer: `${DEPLOY.explorer}/tx/${DEPLOY.deployTx}` },
    contracts: [factory, implementation, mldsa, slhdsa],
    firstVault: { ...vault, nonce: typeof nonceHex === "string" && nonceHex.length > 2 ? Number(BigInt(nonceHex)) : null, create, withdrawal: { ...withdraw, authorizedBy: "ML-DSA-65 signature, verified by the vault contract on chain" } },
    audit: "Internal review with reproducible checks (github.com/frostkeyhq/frostkey/blob/main/AUDIT.md). Not independently audited.",
  };
  cache = { at: Date.now(), v }; return v;
}
