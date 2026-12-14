// Frostkey vault on Robinhood Chain: deployment record (written by chain/scripts/deploy.js) and ABIs.
import dep from "./deploy-4663.json";
import type { Hex } from "viem";

export type Deployment = { chainId: number; chainName: string; explorer: string; rpc: string; factory: Hex | null; implementation: Hex | null; mldsa: Hex; slhdsa: Hex; deployTx?: Hex; block?: number; deployedAt?: string };
export const DEPLOY = dep as Deployment;
export const VAULT_LIVE = !!DEPLOY.factory;

export const FACTORY_ABI = [
  { type: "function", name: "dataAddress", stateMutability: "view", inputs: [{ name: "data", type: "bytes" }], outputs: [{ type: "address" }] },
  { type: "function", name: "predict", stateMutability: "view", inputs: [{ name: "dataA", type: "address" }, { name: "dataB", type: "address" }, { name: "pkHash", type: "bytes32" }, { name: "recoveryKey", type: "bytes32" }, { name: "salt", type: "bytes32" }], outputs: [{ type: "address" }] },
  { type: "function", name: "storeData", stateMutability: "nonpayable", inputs: [{ name: "data", type: "bytes" }], outputs: [{ type: "address" }] },
  { type: "function", name: "createWithKey", stateMutability: "nonpayable", inputs: [{ name: "a", type: "bytes" }, { name: "b", type: "bytes" }, { name: "pkHash", type: "bytes32" }, { name: "recoveryKey", type: "bytes32" }, { name: "salt", type: "bytes32" }], outputs: [{ type: "address" }] },
] as const;

export const VAULT_ABI = [
  { type: "function", name: "nonce", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "policyVersion", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "pkHash", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "execute", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "value", type: "uint256" }, { name: "data", type: "bytes" }, { name: "sig", type: "bytes" }], outputs: [{ type: "bytes" }] },
  { type: "function", name: "recoveryKey", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "dataA", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "dataB", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "setPrimaryKey", stateMutability: "nonpayable", inputs: [{ name: "dataA_", type: "address" }, { name: "dataB_", type: "address" }, { name: "pkHash_", type: "bytes32" }], outputs: [] },
  { type: "function", name: "setRecoveryKey", stateMutability: "nonpayable", inputs: [{ name: "recoveryKey_", type: "bytes32" }], outputs: [] },
  { type: "function", name: "rotationDigest", stateMutability: "view", inputs: [{ name: "dataA_", type: "address" }, { name: "dataB_", type: "address" }, { name: "pkHash_", type: "bytes32" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "rotateWithRecovery", stateMutability: "nonpayable", inputs: [{ name: "dataA_", type: "address" }, { name: "dataB_", type: "address" }, { name: "pkHash_", type: "bytes32" }, { name: "sig", type: "bytes" }], outputs: [] },
  { type: "error", name: "BadSignature", inputs: [] },
  { type: "error", name: "OnlySelf", inputs: [] },
  { type: "error", name: "Reentrancy", inputs: [] },
  { type: "error", name: "CallFailed", inputs: [{ name: "reason", type: "bytes" }] },
  { type: "event", name: "Executed", inputs: [{ name: "nonce", type: "uint256", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "value", type: "uint256", indexed: false }, { name: "digest", type: "bytes32", indexed: false }] },
  { type: "event", name: "PrimaryKeyChanged", inputs: [{ name: "pkHash", type: "bytes32", indexed: false }, { name: "dataA", type: "address", indexed: false }, { name: "dataB", type: "address", indexed: false }, { name: "policyVersion", type: "uint256", indexed: false }, { name: "byRecovery", type: "bool", indexed: false }] },
  { type: "event", name: "RecoveryKeyChanged", inputs: [{ name: "recoveryKey", type: "bytes32", indexed: false }, { name: "policyVersion", type: "uint256", indexed: false }] },
  { type: "event", name: "Received", inputs: [{ name: "from", type: "address", indexed: true }, { name: "value", type: "uint256", indexed: false }] },
  { type: "event", name: "Initialized", inputs: [{ name: "pkHash", type: "bytes32", indexed: false }, { name: "recoveryKey", type: "bytes32", indexed: false }] },
] as const;

export const ERC20_ABI = [
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "transfer", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ type: "bool" }] },
] as const;
