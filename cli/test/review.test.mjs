// Internal review checks (see AUDIT.md). Each test is one claim the site makes, checked against the built engine.
// No mocks; nothing here touches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { slh_dsa_sha2_128s } from "@noble/post-quantum/slh-dsa.js";
import { bytesToHex, hexToBytes, keccak256, toBytes } from "viem";
import { deriveVault, intentDigest, signIntent, signRotation, wipe, SIGN_CONTEXT } from "../dist/engine/keys.js";
import { decodeCalldata, SAMPLES } from "../dist/engine/decoder.js";

const VECTOR = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art";
const TX = { chainId: 4663, vault: "0x00000000000000000000000000000000000000aa", nonce: 7n, policyVersion: 1n, to: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", value: 0n, data: "0xa9059cbb0000000000000000000000008a9424745056eb399fd19a0ec26a14316684e2740000000000000000000000000000000000000000000000000000000005f5e100" };
const ctx = new TextEncoder().encode(SIGN_CONTEXT);
const v = await deriveVault(VECTOR, "");

test("R1 key sizes match FIPS 204 / FIPS 205 parameter sets", () => {
  assert.equal(v.mlPublicKey.length, 1952); assert.equal(v.mlSecretKey.length, 4032);
  assert.equal(v.slhPublicKey.length, 32); assert.equal(v.slhSecretKey.length, 64);
  assert.equal(v.mlCommitment, keccak256(v.mlPublicKey));
});

test("R2 ML-DSA-65 signature verifies outside the engine, only under the Frostkey context", () => {
  const s = signIntent(v, TX);
  const sig = hexToBytes(s.signature), msg = toBytes(s.digest);
  assert.equal(sig.length, 3309);
  assert.equal(ml_dsa65.verify(sig, msg, v.mlPublicKey, { context: ctx }), true);
  assert.equal(ml_dsa65.verify(sig, msg, v.mlPublicKey), false, "no context must fail");
  assert.equal(ml_dsa65.verify(sig, msg, v.mlPublicKey, { context: new TextEncoder().encode("OTHER_V1_TX") }), false);
  const flipped = sig.slice(); flipped[100] ^= 1;
  assert.equal(ml_dsa65.verify(flipped, msg, v.mlPublicKey, { context: ctx }), false);
});

test("R3 the intent digest binds every field (chain, vault, nonce, policy, target, value, calldata)", () => {
  const base = intentDigest(TX);
  const variants = [{ chainId: 1 }, { vault: "0x00000000000000000000000000000000000000ab" }, { nonce: 8n }, { policyVersion: 2n },
    { to: "0x0000000000000000000000000000000000000001" }, { value: 1n }, { data: TX.data.slice(0, -2) + "01" }];
  for (const d of variants) assert.notEqual(intentDigest({ ...TX, ...d }), base, JSON.stringify(d, (_, x) => typeof x === "bigint" ? String(x) : x));
});

test("R4 the 25th word and the two key types are domain-separated", async () => {
  const d = await deriveVault(VECTOR, "duress");
  assert.notEqual(d.mlCommitment, v.mlCommitment);
  assert.notEqual(d.slhCommitment, v.slhCommitment);
  assert.notEqual(bytesToHex(v.mlPublicKey).slice(0, 66), bytesToHex(v.slhPublicKey));
  const spaced = await deriveVault("  " + VECTOR.toUpperCase().replace(/ /g, "   ") + " ", "");
  assert.equal(spaced.mlCommitment, v.mlCommitment, "whitespace and case are normalized");
});

test("R5 SLH-DSA recovery signature verifies and is bound to the new key", () => {
  const r = signRotation(v, TX.vault, keccak256(toBytes("new key")), 1n);
  assert.equal(r.verified, true);
  assert.equal(r.signatureBytes, 7856);
  const other = signRotation(v, TX.vault, keccak256(toBytes("another key")), 1n);
  assert.notEqual(other.digest, r.digest);
});

test("R6 wipe() zeroes both secret keys", async () => {
  const w = await deriveVault(VECTOR, "wipe-test");
  wipe(w);
  assert.ok(w.mlSecretKey.every((b) => b === 0)); assert.ok(w.slhSecretKey.every((b) => b === 0));
  assert.equal(slh_dsa_sha2_128s.verify(new Uint8Array(7856), new Uint8Array(32), w.slhPublicKey), false);
});

test("R7 decoder: built-in samples get the expected severity", () => {
  const sev = (s) => decodeCalldata({ data: s.data, to: s.to }).findings.map((f) => f.severity);
  const [transfer, approve, nft] = SAMPLES;
  assert.ok(!sev(transfer).includes("danger"));
  assert.ok(sev(approve).includes("danger"));
  assert.ok(sev(nft).includes("danger"));
});

test("R8 decoder never throws on malformed input", () => {
  for (const data of ["0x", "0x12", "0xdeadbeef", "0x095ea7b3", "0x" + "ff".repeat(4000), "nothex"]) {
    assert.doesNotThrow(() => decodeCalldata({ data }), data.slice(0, 20));
  }
});
