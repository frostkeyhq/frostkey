// Runs only with FORK=1: the vault against the ML-DSA-65 and SLH-DSA verifiers already live on Robinhood Chain (4663).
const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const path = require("node:path");
const MLDSA = "0xC5EbF62be8262bc2e42719CC2807b9240aBbC7B7", SLHDSA = "0x5eaD072121BE0aF10Bb40edb1498d65369033021";
const PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art";

(process.env.FORK === "1" ? describe : describe.skip)("FrostkeyVault on a Robinhood Chain fork (live verifiers)", function () {
  this.timeout(900_000);
  it("creates a vault, sends ETH and rotates with the recovery key using the mainnet verifiers", async () => {
    expect((await ethers.provider.getCode(MLDSA)).length).to.be.greaterThan(1000);
    const eng = await import(path.join(__dirname, "../../cli/dist/engine/keys.js"));
    const sdk = await import("../sdk/mldsa65.mjs");
    const [me] = await ethers.getSigners(); const bob = { address: ethers.Wallet.createRandom().address };
    const f = await (await ethers.getContractFactory("FrostkeyFactory")).deploy(MLDSA, SLHDSA);
    const v = await eng.deriveVault(PHRASE, "fork-test");
    const { A, B } = sdk.precompute(v.mlPublicKey);
    const rk = ethers.hexlify(v.slhPublicKey);
    const addr = await f.predict(await f.dataAddress(A), await f.dataAddress(B), v.mlCommitment, rk, ethers.ZeroHash);
    await me.sendTransaction({ to: addr, value: ethers.parseEther("1") });
    await (await f.createWithKey(A, B, v.mlCommitment, rk, ethers.ZeroHash)).wait();
    const vault = await ethers.getContractAt("FrostkeyVault", addr);
    const chainId = Number((await ethers.provider.getNetwork()).chainId);
    expect(chainId).to.equal(4663);
    const i = { chainId, vault: addr, nonce: 0n, policyVersion: 1n, to: bob.address, value: 123n, data: "0x" };
    const before = await ethers.provider.getBalance(bob.address);
    const r = await (await vault.execute(bob.address, 123n, "0x", eng.signIntent(v, i).signature)).wait();
    console.log("      live-verifier execute gas", r.gasUsed.toString());
    expect(await ethers.provider.getBalance(bob.address)).to.equal(before + 123n);
    const { slh_dsa_sha2_128s } = await import("@noble/post-quantum/slh-dsa.js");
    const nv = await eng.deriveVault(PHRASE, "fork-next"); const nd = sdk.precompute(nv.mlPublicKey);
    await f.storeData(nd.A); await f.storeData(nd.B);
    const dA = await f.dataAddress(nd.A), dB = await f.dataAddress(nd.B);
    const digest = await vault.rotationDigest(dA, dB, nv.mlCommitment);
    await (await vault.rotateWithRecovery(dA, dB, nv.mlCommitment, slh_dsa_sha2_128s.sign(ethers.getBytes(digest), v.slhSecretKey))).wait();
    expect(await vault.pkHash()).to.equal(nv.mlCommitment);
  });
});
