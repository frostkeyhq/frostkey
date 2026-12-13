# Frostkey Phase 01: internal review

**What this is:** a review of the Phase 01 engine by the Frostkey team, written so anyone can rerun every check. **What it is not:** an independent third-party audit. There is no vault contract yet, so there is no smart-contract audit either.

Date: December 2026 · Engine: `lib/engine/` (`keys.ts`, `decoder.ts`, `scanner.ts`) · Package: [`frostkey-cli@0.1.0`](https://www.npmjs.com/package/frostkey-cli)

## Reproduce it

```sh
git clone https://github.com/frostkeyhq/frostkey && cd frostkey/cli
npm install && npm run build
node --test test/*.test.mjs                  # 15 offline checks
FROSTKEY_NET=1 node --test test/cli.test.mjs # adds the live scanner check
```

Result at the time of writing (Node 26, @noble/post-quantum 0.8.0, @scure/bip39 2.5.0): **16 passed, 0 failed**.

## Scope and results

| # | Claim on the site | How it was checked | Test | Result |
|---|---|---|---|---|
| 1 | 24 words follow BIP-39 | Official BIP-39 test vector (24 × "abandon … art", passphrase `TREZOR`) | `cli.test.mjs` | Pass |
| 2 | Keys are NIST ML-DSA-65 (FIPS 204) and SLH-DSA-SHA2-128s (FIPS 205) | Key and signature sizes against the parameter sets: 1,952 / 4,032 / 3,309 bytes and 32 / 64 / 7,856 bytes | R1, R5 | Pass |
| 3 | Signatures verify outside the browser | Signature from the engine re-verified with `@noble/post-quantum` directly; fails without the `FROSTKEY_V1_TX` context, under another context and after a one-bit flip | R2 | Pass |
| 4 | A signature covers the whole transaction | Changing any of chain id, vault, nonce, policy version, target, value or calldata changes the digest | R3 | Pass |
| 5 | The 25th word opens a different vault | Same phrase, different passphrase → different ML-DSA and SLH-DSA commitments; case and spacing are normalized | R4, `cli.test.mjs` | Pass |
| 6 | SLH-DSA is the recovery key | Rotation message signed with SLH-DSA verifies and is bound to the new key commitment | R5 | Pass |
| 7 | Wipe clears keys | `wipe()` zeroes both secret keys | R6 | Pass |
| 8 | The decoder warns on drainers | Unlimited `approve` and `setApprovalForAll` flagged as danger, a plain transfer is not; malformed calldata never throws | R7, R8, `cli.test.mjs` | Pass |
| 9 | The scanner reads live chains | A known exposed address returns `exposed`; an unused address returns `not-seen` on Robinhood Chain | `cli.test.mjs` (network) | Pass |
| 10 | Signed intents can be checked offline | `frostkey verify` accepts a signed intent and rejects one with a changed target | `cli.test.mjs` | Pass |

## Design notes checked by reading the code

- Derivation: BIP-39 seed → HKDF-SHA512 with salt `frostkey/pq-vault/v1` and separate info strings for each key type, so the two keys never share seed material.
- Keys are derived in the browser tab. The site has no endpoint that accepts a phrase or a key; the public server routes are the scanner (`/api/scan`) and token info (`/api/token`); `/api/studio/*` is the owner panel and only edits token settings.
- Frostkey implements no cryptographic primitive itself. `@noble/hashes` and `@scure/bip39` have been audited by an independent firm; `@noble/post-quantum` (ML-DSA, SLH-DSA) is self-audited by its author and has not had an independent audit yet, as its README states.

## Known limitations

- **No vault contract is deployed.** Signed intents are real ML-DSA-65 signatures over a digest a contract can recompute, but nothing on-chain executes them yet. Nothing is in custody today.
- JavaScript cannot guarantee that memory is cleared: `wipe()` zeroes the buffers it owns, but copies made by the browser or the garbage collector are out of reach.
- `@noble/post-quantum` is not constant-time against an attacker who can run code on the same machine. Use a clean device for real keys.
- The scanner relies on public RPC endpoints; a lying RPC can return a wrong verdict.
- This review was done by the team that wrote the code.

## Next

An independent review of the vault contract before it holds funds.
