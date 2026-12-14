<p align="center"><img src=".github/assets/banner.jpg" alt="Frostkey: a frozen key inside an ice lattice"></p>
<p align="center"><img src=".github/assets/mark.png" width="88" alt="Frostkey"></p>
<h1 align="center">Frostkey</h1>
<p align="center">Post-quantum keys, an offline transaction decoder and a live exposure scanner for Robinhood Chain.</p>
<p align="center">
  <a href="https://www.npmjs.com/package/frostkey-cli"><img src="https://img.shields.io/npm/v/frostkey-cli?color=0E2148&label=npm%20frostkey-cli" alt="npm frostkey-cli"></a>
  <img src="https://img.shields.io/badge/ML--DSA--65%20%C2%B7%20SLH--DSA--128s-NIST%20FIPS%20204%2F205-0E2148" alt="NIST FIPS 204, 205">
  <img src="https://img.shields.io/badge/Robinhood%20Chain-4663-0E2148" alt="Robinhood Chain 4663">
</p>
<p align="center"><a href="https://frostkey.org">frostkey.org</a> · <a href="https://x.com/frostkeyvault">X @frostkeyvault</a> · <a href="https://www.npmjs.com/package/frostkey-cli">npm frostkey-cli</a> · <a href="https://github.com/frostkeyhq/frostkey/pkgs/npm/frostkey-cli">GitHub Packages</a></p>

Every wallet that has ever sent a transaction has published its ECDSA public key. A large enough quantum computer turns that public key back into the private key. Frostkey starts with the part that matters first: the keys.

| Folder | What it is | Tests |
|---|---|---|
| `lib/engine/` | `keys.ts`: 24-word BIP-39 (+ optional 25th word) → HKDF-SHA512 → ML-DSA-65 (FIPS 204) signing key and SLH-DSA-SHA2-128s (FIPS 205) recovery key, domain-separated intent digests. `decoder.ts`: offline calldata decoder (ERC-20, Permit/Permit2, NFT approvals, Uniswap V2/V3, Universal Router, multicall) with drainer warnings. `scanner.ts`: public-key exposure on Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin. | `cd cli && npm test` |
| `app/`, `components/` | The site (Next.js): landing at `/`, the live engine at `/app`, the owner studio at `/studio`. Keys are derived and held in the browser tab only; the scanner goes through `/api/scan`. | `npm run build` |
| `cli/` | [`frostkey-cli`](https://www.npmjs.com/package/frostkey-cli): the same engine on the command line (`scan`, `decode`, `verify`, `keygen`, `derive`, `vault`, `selftest`, `--json`). | 18 tests incl. the official BIP-39 vector ([AUDIT.md](AUDIT.md)) |

## v2

Same contracts, more control. Nothing was redeployed: v2 uses functions the live vault already had.

- **Move a vault to a new phrase.** Same address and funds, new keys. Signed by the current ML-DSA-65 key, or by the SLH-DSA recovery key (`rotateWithRecovery`). The recovery key then moves to the new phrase too, so the old phrase controls nothing.
- **Tokens from the vault.** `$FROST` and any ERC-20, with the same ML-DSA-65 signature as ETH.
- **Dry run before gas.** Every signed step is run with `eth_call` first, so the deployed verifier checks the signature before the wallet is asked to pay.
- **Vault explorer.** [frostkey.org/vault](https://frostkey.org/vault): any vault's balance, keys, nonce and history; JSON at `/api/vault/<address>`.
- **Batch scan.** Up to 10 addresses at once, CSV export (`POST /api/scan`).
- **CLI 0.2.** `frostkey vault <address>` and `frostkey selftest` (derives a key from the public BIP-39 test phrase, signs, and checks it on the deployed verifier).

## Try it

```sh
npx frostkey-cli scan <your address>          # is your public key already on-chain?
npx frostkey-cli decode 0x095ea7b3…           # what does this transaction really do?
npx frostkey-cli verify frostkey-signed-….json # check a signature exported from the site
npx frostkey-cli vault 0x9d8a9e9c6779f0602fF3fe9BCB62a4F1F8EAF41d  # a vault, read from Robinhood Chain
npx frostkey-cli selftest                     # sign here, verify on the deployed ML-DSA-65 verifier
```

The CLI is on npm as [`frostkey-cli`](https://www.npmjs.com/package/frostkey-cli) and on GitHub Packages as [`@frostkeyhq/frostkey-cli`](https://github.com/frostkeyhq/frostkey/pkgs/npm/frostkey-cli).

## On chain

| Contract | Address (Robinhood Chain, 4663) |
|---|---|
| FrostkeyFactory | [`0x37B122dC60C548da2B06224E65897C14833B1219`](https://robinhoodchain.blockscout.com/address/0x37B122dC60C548da2B06224E65897C14833B1219) · [Sourcify](https://repo.sourcify.dev/4663/0x37B122dC60C548da2B06224E65897C14833B1219) |
| FrostkeyVault (implementation) | [`0x0c4fe501551d7c22e5d01F48Deb452fe0F12bB16`](https://robinhoodchain.blockscout.com/address/0x0c4fe501551d7c22e5d01F48Deb452fe0F12bB16) · [Sourcify](https://repo.sourcify.dev/4663/0x0c4fe501551d7c22e5d01F48Deb452fe0F12bB16) |
| ML-DSA-65 verifier (shared) | [`0xC5EbF62be8262bc2e42719CC2807b9240aBbC7B7`](https://robinhoodchain.blockscout.com/address/0xC5EbF62be8262bc2e42719CC2807b9240aBbC7B7) |
| SLH-DSA verifier (shared) | [`0x5eaD072121BE0aF10Bb40edb1498d65369033021`](https://robinhoodchain.blockscout.com/address/0x5eaD072121BE0aF10Bb40edb1498d65369033021) |

First vault on mainnet: [`0x9d8a…F41d`](https://robinhoodchain.blockscout.com/address/0x9d8a9e9c6779f0602fF3fe9BCB62a4F1F8EAF41d), created in [`0xc009…1399`](https://robinhoodchain.blockscout.com/tx/0xc009c8adb5a7ff47fc5e42247fea2b76919671ae5fd8d8493b9cd5cebb501399) (6.31M gas). First withdrawal authorized by an ML-DSA-65 signature and checked on chain: [`0x1a67…fa73`](https://robinhoodchain.blockscout.com/tx/0x1a6735f87f6bb2bc4b360ce56013b7c0c8e97b6e09b87c9d0859683f2e6bfa73) (0.0005 ETH, 5.26M gas).

Everything above, read live from the chain as JSON: [frostkey.org/api/vault](https://frostkey.org/api/vault). Signature check run live against the deployed verifier and vault (valid accepted; tampered, replayed, forged and wrong-key rejected, plus a key derived from the public BIP-39 test phrase): [frostkey.org/api/selftest](https://frostkey.org/api/selftest). Contracts and tests are in [`chain/`](chain). Not independently audited; start with small amounts.

## Run the site

```sh
npm install
npm run dev     # http://localhost:3000
```

## Status

Phase 01 engine, reviewed internally with 16 reproducible checks: see [AUDIT.md](AUDIT.md). This is not a third-party audit. The vault contract is live on Robinhood Chain (see On chain above) and has not had an independent audit. Nothing here is investment advice.

MIT
