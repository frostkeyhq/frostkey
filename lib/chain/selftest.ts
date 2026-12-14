import { decodeFunctionData, encodeFunctionData, decodeFunctionResult, keccak256, toBytes, toHex, type Hex } from "viem";
import { DEPLOY, VAULT_ABI } from "@/lib/chain";
import { FIRST_VAULT } from "@/lib/chain/proof";
import { precompute } from "@/lib/chain/mldsa-data";
import { deriveVault, signIntent, intentDigest, wipe, SIGN_CONTEXT } from "@/lib/engine/keys";

// Public BIP-39 test phrase (all-zero entropy). Never a real wallet.
export const TEST_PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art";

const VERIFY_ABI = [{ type: "function", name: "verify", stateMutability: "view", inputs: [{ name: "m", type: "bytes" }, { name: "ctx", type: "bytes" }, { name: "sig", type: "bytes" }, { name: "dataA", type: "address" }, { name: "dataB", type: "address" }], outputs: [{ type: "bool" }] }] as const;
const GETTERS = [
  { type: "function", name: "dataA", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "dataB", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
] as const;
const CTX = toHex(SIGN_CONTEXT);
const BAD_SIG = keccak256(toBytes("BadSignature()")).slice(0, 10);
// Stand-in addresses for the test key's data contracts, filled by eth_call state override (code = 0x00 ‖ data).
const FAKE_A = "0x00000000000000000000000000000000f0057a0a" as Hex;
const FAKE_B = "0x00000000000000000000000000000000f0057a0b" as Hex;

async function call(to: Hex, data: Hex, override?: Record<string, { code: Hex }>) {
  const params: unknown[] = [{ to, data, gas: "0x5f5e100" }, "latest"];
  if (override) params.push(override);
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(DEPLOY.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params }), cache: "no-store", signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      if (j.error) {
        const msg = String(j.error.message ?? "");
        if (/revert/i.test(msg)) return { reverted: true as const, error: (j.error.data as string | undefined)?.startsWith(BAD_SIG) ? "BadSignature()" : msg };
        throw new Error(msg); // rate limit or node error: retry
      }
      if (typeof j.result === "string") return { reverted: false as const, result: j.result as Hex };
    } catch {}
    await new Promise((ok) => setTimeout(ok, 800 * (i + 1)));
  }
  throw new Error("Robinhood Chain RPC unreachable, try again in a minute");
}
const flip = (sig: Hex, at = 100) => { const b = toBytes(sig); b[at] ^= 1; return toHex(b); };
async function verify(m: Hex, sig: Hex, a: Hex, b: Hex, override?: Record<string, { code: Hex }>) {
  const r = await call(DEPLOY.mldsa, encodeFunctionData({ abi: VERIFY_ABI, functionName: "verify", args: [m, CTX, sig, a, b] }), override);
  return r.reverted ? null : decodeFunctionResult({ abi: VERIFY_ABI, functionName: "verify", data: r.result });
}
async function rpc(method: string, params: unknown[]) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(DEPLOY.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store", signal: AbortSignal.timeout(10000) });
      const j = await r.json(); if (j.result) return j.result;
    } catch {}
    await new Promise((ok) => setTimeout(ok, 800 * (i + 1)));
  }
  throw new Error("Robinhood Chain RPC unreachable, try again in a minute");
}

let cache: { at: number; v: unknown } | null = null;
// Runs against the deployed contracts with eth_call: no gas, no transaction, nothing changes on chain.
export async function selfTest() {
  if (cache && Date.now() - cache.at < 300_000) return cache.v;
  const vault = FIRST_VAULT.address as Hex;

  // 1) The real mainnet signature: replay the ML-DSA-65 signature from the first withdrawal against the vault's own key data.
  const tx = await rpc("eth_getTransactionByHash", [FIRST_VAULT.withdrawTx]);
  const rc = await rpc("eth_getTransactionReceipt", [FIRST_VAULT.withdrawTx]);
  const dA = await call(vault, encodeFunctionData({ abi: GETTERS, functionName: "dataA" }));
  const dB = await call(vault, encodeFunctionData({ abi: GETTERS, functionName: "dataB" }));
  const nonceNow = await call(vault, encodeFunctionData({ abi: VAULT_ABI, functionName: "nonce" }));
  const ex = decodeFunctionData({ abi: VAULT_ABI, data: tx.input as Hex });
  const [to, value, data, sig] = ex.args as [Hex, bigint, Hex, Hex];
  const executed = (rc.logs as { address: string; topics: Hex[]; data: Hex }[]).find((l) => l.address.toLowerCase() === vault.toLowerCase() && l.topics.length === 3);
  const signedDigest = executed ? (`0x${executed.data.slice(-64)}` as Hex) : null;
  const dataA = dA.reverted ? null : (`0x${dA.result.slice(-40)}` as Hex);
  const dataB = dB.reverted ? null : (`0x${dB.result.slice(-40)}` as Hex);
  const realOk = signedDigest && dataA && dataB ? await verify(signedDigest, sig, dataA, dataB) : null;
  const realTampered = signedDigest && dataA && dataB ? await verify(signedDigest, flip(sig), dataA, dataB) : null;
  const realOtherMsg = dataA && dataB ? await verify(keccak256(toBytes("a different intent")), sig, dataA, dataB) : null;
  const replay = await call(vault, encodeFunctionData({ abi: VAULT_ABI, functionName: "execute", args: [to, value, data, sig] }));
  const forged = await call(vault, encodeFunctionData({ abi: VAULT_ABI, functionName: "execute", args: [to, value, data, flip(sig)] }));

  // 2) A fresh key from a public BIP-39 test phrase: derive, sign an intent for the vault, check it with the deployed verifier.
  const t0 = Date.now();
  const k = await deriveVault(TEST_PHRASE);
  const { A, B } = precompute(k.mlPublicKey);
  const nonce = nonceNow.reverted ? 0n : BigInt(nonceNow.result);
  const intent = { chainId: DEPLOY.chainId, vault, nonce, policyVersion: 0n, to: "0x000000000000000000000000000000000000dEaD" as Hex, value: 1n, data: "0x" as Hex };
  const s = signIntent(k, intent);
  const derived = { mlPublicKeyBytes: k.mlPublicKey.length, slhPublicKeyBytes: k.slhPublicKey.length, mlCommitment: k.mlCommitment, slhCommitment: k.slhCommitment, fingerprint: k.fingerprint, ms: Date.now() - t0 };
  wipe(k);
  const ov = { [FAKE_A]: { code: toHex(new Uint8Array([0, ...A])) }, [FAKE_B]: { code: toHex(new Uint8Array([0, ...B])) } };
  const freshOk = await verify(s.digest, s.signature as Hex, FAKE_A, FAKE_B, ov);
  const freshTampered = await verify(s.digest, flip(s.signature as Hex), FAKE_A, FAKE_B, ov);
  const freshOtherMsg = await verify(intentDigest({ ...intent, value: 2n }), s.signature as Hex, FAKE_A, FAKE_B, ov);
  const freshWrongKey = dataA && dataB ? await verify(s.digest, s.signature as Hex, dataA, dataB) : null;

  const checks = {
    realSignatureAccepted: realOk === true,
    realSignatureTamperedRejected: realTampered === false,
    realSignatureOtherMessageRejected: realOtherMsg === false,
    vaultRejectsReplay: replay.reverted,
    vaultRejectsForgedSignature: forged.reverted,
    testKeySignatureAccepted: freshOk === true,
    testKeyTamperedRejected: freshTampered === false,
    testKeyOtherIntentRejected: freshOtherMsg === false,
    testKeyRejectedByOtherVaultKey: freshWrongKey === false,
  };
  const v = {
    pass: Object.values(checks).every(Boolean), checks, chainId: DEPLOY.chainId, rpc: DEPLOY.rpc, ranAt: new Date().toISOString(),
    method: "eth_call against the deployed contracts (no gas, no transaction). Cached 5 minutes.",
    verifier: { address: DEPLOY.mldsa, sourcify: `https://sourcify.dev/server/v2/contract/${DEPLOY.chainId}/${DEPLOY.mldsa}`, function: "verify(bytes m, bytes ctx, bytes sig, address dataA, address dataB) returns (bool)", context: SIGN_CONTEXT },
    mainnetSignature: {
      vault, withdrawTx: FIRST_VAULT.withdrawTx, signedDigest, digestSource: "Executed event emitted by the vault in the withdrawal receipt",
      signatureBytes: (sig.length - 2) / 2, dataA, dataB,
      results: { original: realOk, oneBitFlipped: realTampered, differentMessage: realOtherMsg },
      vaultExecute: { replayOfSameSignature: replay.reverted ? `reverted (${replay.error})` : "accepted", forgedSignature: forged.reverted ? `reverted (${forged.error})` : "accepted" },
    },
    testKey: {
      phrase: "BIP-39 test phrase: 'abandon' x23 + 'art' (all-zero entropy, public, never use for funds)",
      derivation: "BIP-39 seed -> HKDF-SHA512 (salt frostkey/pq-vault/v1) -> ML-DSA-65 + SLH-DSA-SHA2-128s keygen (lib/engine/keys.ts, same code as the app and frostkey-cli)",
      derived, intent: { ...intent, nonce: intent.nonce.toString(), value: intent.value.toString(), policyVersion: "0" }, digest: s.digest, signatureBytes: s.signatureBytes,
      keyData: "precomputed A/B for this key placed at stand-in addresses with eth_call state override (code = 0x00 || data), exactly how the factory stores it",
      results: { valid: freshOk, oneBitFlipped: freshTampered, differentIntent: freshOtherMsg, againstFirstVaultKey: freshWrongKey },
    },
    reproduce: "git clone https://github.com/frostkeyhq/frostkey && npm i && node --test cli/test (or: npx frostkey-cli derive / sign / verify)",
  };
  cache = { at: Date.now(), v }; return v;
}
