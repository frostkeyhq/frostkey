# Frostkey Phase 01: internal review

**What this is:** a review of the Phase 01 engine and the vault contract by the Frostkey team, written so anyone can rerun every check. **What it is not:** an independent third-party audit.

Date: December 2026 · Engine: `lib/engine/` (`keys.ts`, `decoder.ts`, `scanner.ts`) · Contracts: `chain/contracts/` (`FrostkeyVault.sol`, `FrostkeyFactory.sol`) · Package: [`frostkey-cli@0.1.0`](https://www.npmjs.com/package/frostkey-cli)

## Reproduce it

```sh
git clone https://github.com/frostkeyhq/frostkey && cd frostkey/cli
npm install && npm run build
node --test test/*.test.mjs                  # 15 offline checks
FROSTKEY_NET=1 node --test test/cli.test.mjs # adds the live scanner check

cd ../chain && npm install
npx hardhat test                             # 11 vault checks, signed by the real engine
FORK=1 npx hardhat test test/fork.test.js    # the vault against the verifiers live on Robinhood Chain
```

Result at the time of writing (Node 26, @noble/post-quantum 0.8.0, @scure/bip39 2.5.0): engine **16 passed**, vault **11 passed**, fork against the live verifiers **1 passed**, browser end-to-end on a fork **19 passed**, live site audit **64 passed**, 0 failed.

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

## Vault contract

`FrostkeyVault` is a smart account with no owner address, no admin and no upgrade. Funds move only through `execute(to, value, data, sig)`, which recomputes the exact digest the browser signs and checks the ML-DSA-65 signature with the verifier already live on Robinhood Chain (`0xC5Eb…B7B7`, FIPS 204). Any wallet can submit the transaction and pay gas; it gains no power over the vault. `FrostkeyFactory` stores the key data and creates each vault as an EIP-1167 clone at an address fixed by its keys, so a vault can be funded before it exists and nobody can claim that address with other keys.

| # | Property | Test | Result |
|---|---|---|---|
| 11 | The contract's digest equals the browser engine's `intentDigest` | `vault.test.js` | Pass |
| 12 | ETH and ERC-20 move with an engine signature submitted by any wallet (about 5.3M gas per call) | `vault.test.js`, `fork.test.js` | Pass |
| 13 | Rejected: replay, changed amount, recipient or calldata, a flipped signature byte, the 25th-word key, a signature without the Frostkey context, an empty signature | `vault.test.js` | Pass |
| 14 | A failed inner call reverts everything and keeps the nonce; re-entry from the called contract is blocked | `vault.test.js` | Pass |
| 15 | Key changes only through a signed `execute()`; every key change voids older signatures | `vault.test.js` | Pass |
| 16 | The SLH-DSA recovery key (FIPS 205, verifier `0x5eaD…3021`) replaces the primary key with the engine's `signRotation` digest; swapped data addresses and replays are rejected | `vault.test.js`, `fork.test.js` | Pass |
| 17 | Neither the implementation nor a created vault can be initialized twice | `vault.test.js` | Pass |
| 18 | In the browser, on a fork holding the live factory: wallet rejections and pending requests explained, chain switch, predict, create, outside deposit picked up, bad recipient and over-balance refused, send, Max withdrawal, live nonce in the offline signer | `chain/scripts/e2e-app.mjs` (19 checks) | Pass |
| 19 | The live site: every page, API, link, image and video, scanner (EVM, contract, unused, Bitcoin, invalid), decoder samples and garbage input, key generation, 25th word, signing, export, SLH-DSA recovery, wipe, wallet error paths, mobile layout | `scripts/audit-site.mjs` (64 checks) | Pass |
| 20 | v2 in the browser on a fork holding the live factory, verifiers and $FROST: dry run shown before each send; $FROST sent from the vault; rotation signed by the ML-DSA-65 key (pkHash changes, same address and funds, new phrase then moves funds); rotation signed by the SLH-DSA recovery key; explorer reads policy v5 and both rotation kinds; no page errors | `chain/scripts/e2e-v2.mjs` | 18/18 pass |

## Design notes checked by reading the code

- Derivation: BIP-39 seed → HKDF-SHA512 with salt `frostkey/pq-vault/v1` and separate info strings for each key type, so the two keys never share seed material.
- Keys are derived in the browser tab. The site has no endpoint that accepts a phrase or a key; the public server routes are the scanner (`/api/scan`) and token info (`/api/token`); `/api/studio/*` is the owner panel and only edits token settings.
- Frostkey implements no cryptographic primitive itself. `@noble/hashes` and `@scure/bip39` have been audited by an independent firm; `@noble/post-quantum` (ML-DSA, SLH-DSA) is self-audited by its author and has not had an independent audit yet, as its README states.

## Known limitations

- **The vault contract has not had an independent audit.** Start with small amounts. Its deployment, if made, is recorded in `lib/chain/deploy-4663.json` and verified on Sourcify.
- The recovery key comes from the same 24 words as the signing key. It protects against lattice signatures being broken, not against a stolen phrase.
- Each ML-DSA-65 check costs about 5.3M gas. The verifiers are shared, stateless contracts deployed by the Clavys project; Frostkey does not control them and they have no owner.
- JavaScript cannot guarantee that memory is cleared: `wipe()` zeroes the buffers it owns, but copies made by the browser or the garbage collector are out of reach.
- `@noble/post-quantum` is not constant-time against an attacker who can run code on the same machine. Use a clean device for real keys.
- The scanner relies on public RPC endpoints; a lying RPC can return a wrong verdict.
- This review was done by the team that wrote the code.

## Next

An independent review of the vault contract.
