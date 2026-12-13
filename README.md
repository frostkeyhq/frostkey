<p align="center"><img src=".github/assets/banner.jpg" alt="Frostkey: a frozen key inside an ice lattice"></p>
<p align="center"><img src=".github/assets/mark.png" width="88" alt="Frostkey"></p>
<h1 align="center">Frostkey</h1>
<p align="center">Post-quantum key custody, an offline transaction decoder and a live exposure scanner for Robinhood Chain.</p>
<p align="center">
  <a href="https://www.npmjs.com/package/frostkey-cli"><img src="https://img.shields.io/npm/v/frostkey-cli?color=0E2148&label=npm%20frostkey-cli" alt="npm frostkey-cli"></a>
  <img src="https://img.shields.io/badge/ML--DSA--65%20%C2%B7%20SLH--DSA--128s-NIST%20FIPS%20204%2F205-0E2148" alt="NIST FIPS 204, 205">
  <img src="https://img.shields.io/badge/Robinhood%20Chain-4663-0E2148" alt="Robinhood Chain 4663">
</p>
<p align="center"><a href="https://frostkey.org">frostkey.org</a> · <a href="https://www.npmjs.com/package/frostkey-cli">npm frostkey-cli</a> · <a href="https://github.com/frostkeyhq/frostkey/pkgs/npm/frostkey-cli">GitHub Packages</a></p>

Every wallet that has ever sent a transaction has published its ECDSA public key. A large enough quantum computer turns that public key back into the private key. Frostkey starts with the part that matters first: the keys.

| Folder | What it is | Tests |
|---|---|---|
| `lib/engine/` | `keys.ts`: 24-word BIP-39 (+ optional 25th word) → HKDF-SHA512 → ML-DSA-65 (FIPS 204) signing key and SLH-DSA-SHA2-128s (FIPS 205) recovery key, domain-separated intent digests. `decoder.ts`: offline calldata decoder (ERC-20, Permit/Permit2, NFT approvals, Uniswap V2/V3, Universal Router, multicall) with drainer warnings. `scanner.ts`: public-key exposure on Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin. | `cd cli && npm test` |
| `app/`, `components/` | The site (Next.js): landing at `/`, the live engine at `/app`, the owner studio at `/studio`. Keys are derived and held in the browser tab only; the scanner goes through `/api/scan`. | `npm run build` |
| `cli/` | [`frostkey-cli`](https://www.npmjs.com/package/frostkey-cli): the same engine on the command line (`scan`, `decode`, `verify`, `keygen`, `derive`, `--json`). | 8 tests incl. the official BIP-39 vector |

## Try it

```sh
npx frostkey-cli scan <your address>          # is your public key already on-chain?
npx frostkey-cli decode 0x095ea7b3…           # what does this transaction really do?
npx frostkey-cli verify frostkey-signed-….json # check a signature exported from the site
```

The CLI is on npm as [`frostkey-cli`](https://www.npmjs.com/package/frostkey-cli) and on GitHub Packages as [`@frostkeyhq/frostkey-cli`](https://github.com/frostkeyhq/frostkey/pkgs/npm/frostkey-cli).

## Run the site

```sh
npm install
npm run dev     # http://localhost:3000
```

## Status

Phase 01 engine, internally audited: key derivation checked against the official BIP-39 test vector, ML-DSA-65 signatures re-verified outside the browser, the decoder run against real Permit2, Universal Router and multicall transactions, and every scanner chain checked live. The vault contract is not deployed yet, so signed intents cannot be executed on-chain. Nothing here is investment advice.

MIT
