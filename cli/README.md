# frostkey-cli

Post-quantum tools for Robinhood Chain, from [Frostkey](https://frostkey.org).

```sh
npx frostkey-cli scan 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045
```

| Command | What it does | Network |
|---|---|---|
| `frostkey scan <address>` | Is the address's public key already on-chain? EVM (Robinhood Chain, Ethereum, Base, Arbitrum) or Bitcoin (P2PKH, P2SH, P2WPKH, Taproot). | public RPC / blockstream.info |
| `frostkey decode <calldata> [--to] [--value] [--from]` | Human-readable intent of a transaction, with drainer / unlimited-approval / foreign-recipient warnings. Exit code 2 on a danger finding. | none |
| `frostkey verify <signed.json>` | Recomputes the digest of an intent exported from frostkey.org and verifies its ML-DSA-65 (FIPS 204) signature. Exit code 1 if anything is off. | none |
| `frostkey keygen [--passphrase <w>]` | New 24-word BIP-39 phrase and its ML-DSA-65 / SLH-DSA-SHA2-128s commitments. | none |
| `frostkey derive [--passphrase <w>]` | Reads an existing phrase from stdin and prints its commitments. | none |
| `frostkey vault <address>` | A Frostkey vault's balance, nonce, policy version, keys and event history, read from Robinhood Chain. Exit code 2 if the address is not a Frostkey vault. | public RPC |
| `frostkey selftest` | Derives a key from the public BIP-39 test phrase on your machine, signs an intent and asks the deployed ML-DSA-65 verifier (eth_call, no gas): valid accepted, a flipped bit and a different intent rejected. Exit code 1 on failure. | public RPC |

Add `--json` to any command for machine-readable output.

## Key derivation

24-word BIP-39 phrase + optional 25th word → 64-byte seed → HKDF-SHA512 (salt `frostkey/pq-vault/v1`) → a 32-byte ML-DSA-65 seed and a 48-byte SLH-DSA-SHA2-128s seed. A different 25th word gives a completely separate vault (decoy / duress).

Signed intents bind chain id, vault, nonce, policy version, target, value and `keccak256(calldata)` under the context `FROSTKEY_V1_TX`.

## Status

v2 (0.2.0), internally reviewed, not independently audited. The Frostkey vault contract is live on Robinhood Chain (factory `0x37B122dC60C548da2B06224E65897C14833B1219`); signed intents are executed from frostkey.org/app. Keep `keygen` output offline and on paper.

MIT
