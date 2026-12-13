// Frostkey vault on Robinhood Chain: deployment record (written by chain/scripts/deploy.js) and ABIs.
import dep from "./deploy-4663.json";
import type { Hex } from "viem";

export type Deployment = { chainId: number; chainName: string; explorer: string; rpc: string; factory: Hex | null; implementation: Hex | null; mldsa: Hex; slhdsa: Hex; deployTx?: Hex; block?: number; deployedAt?: string };
export const DEPLOY = dep as Deployment;
export const VAULT_LIVE = !!DEPLOY.factory;

export const FACTORY_ABI = [
  { type: "function", name: "dataAddress", stateMutability: "view", inputs: [{ name: "data", type: "bytes" }], outputs: [{ type: "address" }] },
  { type: "function", name: "predict", stateMutability: "view", inputs: [{ name: "dataA", type: "address" }, { name: "dataB", type: "address" }, { name: "pkHash", type: "bytes32" }, { name: "recoveryKey", type: "bytes32" }, { name: "salt", type: "bytes32" }], outputs: [{ type: "address" }] },
  { type: "function", name: "createWithKey", stateMutability: "nonpayable", inputs: [{ name: "a", type: "bytes" }, { name: "b", type: "bytes" }, { name: "pkHash", type: "bytes32" }, { name: "recoveryKey", type: "bytes32" }, { name: "salt", type: "bytes32" }], outputs: [{ type: "address" }] },
] as const;

export const VAULT_ABI = [
  { type: "function", name: "nonce", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "policyVersion", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "pkHash", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "execute", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "value", type: "uint256" }, { name: "data", type: "bytes" }, { name: "sig", type: "bytes" }], outputs: [{ type: "bytes" }] },
] as const;
