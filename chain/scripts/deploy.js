// npx hardhat run scripts/deploy.js --network robinhood   (run through scripts/deploy.sh)
// Deploys FrostkeyFactory (which deploys the vault implementation) against the ML-DSA-65 and SLH-DSA verifiers already
// live on Robinhood Chain, then writes ../lib/chain/deploy-4663.json for the site.
const { ethers, network } = require("hardhat");
const fs = require("node:fs"), path = require("node:path");
const MLDSA = process.env.MLDSA || "0xC5EbF62be8262bc2e42719CC2807b9240aBbC7B7";
const SLHDSA = process.env.SLHDSA || "0x5eaD072121BE0aF10Bb40edb1498d65369033021";

async function main() {
  const [me] = await ethers.getSigners();
  const { chainId } = await ethers.provider.getNetwork();
  const bal = await ethers.provider.getBalance(me.address);
  console.log(`Network ${network.name} (${chainId}), deployer ${me.address}, balance ${ethers.formatEther(bal)} ETH`);
  for (const [n, a] of [["MLDSA65Verifier", MLDSA], ["SLHDSA128sVerifier", SLHDSA]]) {
    if ((await ethers.provider.getCode(a)).length < 1000) throw new Error(`${n} not found at ${a}`);
  }
  const F = await ethers.getContractFactory("FrostkeyFactory");
  const f = await F.deploy(MLDSA, SLHDSA);
  const tx = f.deploymentTransaction();
  console.log("FrostkeyFactory tx", tx.hash);
  const r = await tx.wait();
  const out = {
    product: "Frostkey", chainId: Number(chainId), chainName: "Robinhood Chain",
    explorer: "https://robinhoodchain.blockscout.com", rpc: "https://rpc.mainnet.chain.robinhood.com",
    factory: await f.getAddress(), implementation: await f.implementation(), mldsa: MLDSA, slhdsa: SLHDSA,
    deployer: me.address, deployTx: tx.hash, block: r.blockNumber, deployedAt: new Date().toISOString(),
  };
  const file = path.join(__dirname, `../../lib/chain/deploy-${out.chainId}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
