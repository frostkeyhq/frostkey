// Robinhood Chain reads for `frostkey vault` and `frostkey selftest`: public RPC only, no wallet, no gas.
import { decodeFunctionResult, encodeFunctionData, formatEther, getAddress, isAddress, keccak256, toBytes, toHex, type Hex } from "viem";
import { deriveVault, intentDigest, signIntent, wipe, SIGN_CONTEXT } from "./engine/keys.js";
import { precompute } from "./engine/mldsa-data.js";

export const CHAIN = {
  id: 4663, rpc: process.env.FROSTKEY_RPC || "https://rpc.mainnet.chain.robinhood.com",
  factory: "0x37B122dC60C548da2B06224E65897C14833B1219", implementation: "0x0c4fe501551d7c22e5d01F48Deb452fe0F12bB16",
  mldsa: "0xC5EbF62be8262bc2e42719CC2807b9240aBbC7B7" as Hex, deployBlock: 136868052,
} as const;
export const TEST_PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art";

async function rpc(method: string, params: unknown[]) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(CHAIN.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(20000) });
      const j = await r.json() as { result?: unknown; error?: { message?: string; data?: string } };
      if (j.error) { if (/revert/i.test(j.error.message ?? "")) return { revert: j.error.data ?? "0x" }; throw new Error(j.error.message); }
      return j.result;
    } catch (e) { if (i === 5) throw e; }
    await new Promise((ok) => setTimeout(ok, 700 * (i + 1)));
  }
}
const G = (name: string, out = "uint256") => ({ type: "function", name, stateMutability: "view", inputs: [], outputs: [{ type: out }] }) as const;
const VAULT = [G("nonce"), G("policyVersion"), G("pkHash", "bytes32"), G("recoveryKey", "bytes32"), G("dataA", "address"), G("dataB", "address")] as const;
const VERIFY = [{ type: "function", name: "verify", stateMutability: "view", inputs: [{ name: "m", type: "bytes" }, { name: "ctx", type: "bytes" }, { name: "sig", type: "bytes" }, { name: "dataA", type: "address" }, { name: "dataB", type: "address" }], outputs: [{ type: "bool" }] }] as const;
const read = async (to: string, name: typeof VAULT[number]["name"]) => {
  const r = await rpc("eth_call", [{ to, data: encodeFunctionData({ abi: VAULT, functionName: name }) }, "latest"]) as Hex;
  return decodeFunctionResult({ abi: VAULT, functionName: name, data: r });
};
const TOPICS: Record<string, string> = {
  [keccak256(toBytes("Initialized(bytes32,bytes32)"))]: "created", [keccak256(toBytes("Executed(uint256,address,uint256,bytes32)"))]: "executed",
  [keccak256(toBytes("PrimaryKeyChanged(bytes32,address,address,uint256,bool)"))]: "primary key changed", [keccak256(toBytes("RecoveryKeyChanged(bytes32,uint256)"))]: "recovery key changed",
  [keccak256(toBytes("Received(address,uint256)"))]: "received",
};

export async function vault(input: string) {
  if (!isAddress(input)) throw new Error("not an address");
  const address = getAddress(input);
  const code = String(await rpc("eth_getCode", [address, "latest"])).toLowerCase();
  const m = /^0x363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3$/.exec(code);
  if (!m || `0x${m[1]}` !== CHAIN.implementation.toLowerCase()) return { address, isFrostkey: false as const };
  const [balance, nonce, policyVersion, pkHash, recoveryKey, dataA, dataB] = await Promise.all([
    rpc("eth_getBalance", [address, "latest"]), read(address, "nonce"), read(address, "policyVersion"), read(address, "pkHash"), read(address, "recoveryKey"), read(address, "dataA"), read(address, "dataB"),
  ]);
  const logs = await rpc("eth_getLogs", [{ address, fromBlock: toHex(CHAIN.deployBlock), toBlock: "latest" }]) as { topics: string[]; blockNumber: string; transactionHash: string }[];
  const history = logs.map((l) => ({ event: TOPICS[l.topics[0]] ?? "other", block: parseInt(l.blockNumber, 16), tx: l.transactionHash })).reverse();
  return { address, isFrostkey: true as const, balanceEth: formatEther(BigInt(balance as string)), nonce, policyVersion, pkHash, recoveryKey, dataA, dataB, history };
}

// Derive a key from the public BIP-39 test phrase on this machine, sign an intent, and ask the deployed verifier
// (eth_call, key data supplied by state override exactly as the factory stores it: 0x00 || data).
export async function selftest() {
  const k = await deriveVault(TEST_PHRASE);
  const { A, B } = precompute(k.mlPublicKey);
  const intent = { chainId: CHAIN.id, vault: "0x9d8a9e9c6779f0602fF3fe9BCB62a4F1F8EAF41d" as Hex, nonce: 0n, policyVersion: 1n, to: "0x000000000000000000000000000000000000dEaD" as Hex, value: 1n, data: "0x" as Hex };
  const s = signIntent(k, intent); wipe(k);
  const fa = "0x00000000000000000000000000000000f0057a0a", fb = "0x00000000000000000000000000000000f0057a0b";
  const ov = { [fa]: { code: toHex(new Uint8Array([0, ...A])) }, [fb]: { code: toHex(new Uint8Array([0, ...B])) } };
  const ctx = toHex(SIGN_CONTEXT);
  const ask = async (m: Hex, sig: Hex) => {
    const r = await rpc("eth_call", [{ to: CHAIN.mldsa, data: encodeFunctionData({ abi: VERIFY, functionName: "verify", args: [m, ctx, sig, fa, fb] }), gas: "0x5f5e100" }, "latest", ov]);
    return typeof r === "string" ? decodeFunctionResult({ abi: VERIFY, functionName: "verify", data: r as Hex }) : null;
  };
  const flipped = (() => { const b = toBytes(s.signature as Hex); b[100] ^= 1; return toHex(b); })();
  const results = {
    validSignature: await ask(s.digest, s.signature as Hex),
    oneBitFlipped: await ask(s.digest, flipped),
    differentIntent: await ask(intentDigest({ ...intent, value: 2n }), s.signature as Hex),
  };
  const pass = results.validSignature === true && results.oneBitFlipped === false && results.differentIntent === false;
  return { pass, verifier: CHAIN.mldsa, rpc: CHAIN.rpc, digest: s.digest, signatureBytes: s.signatureBytes, results };
}
