// FrostkeyVault end to end, signed by the real Frostkey engine (cli/dist/engine/keys.js, built from lib/engine/keys.ts),
// verified by the same ML-DSA-65 / SLH-DSA verifier code that is deployed on Robinhood Chain.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const path = require("node:path");

const ENGINE = path.join(__dirname, "../../cli/dist/engine/keys.js");
const PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art";
const ZERO_SALT = ethers.ZeroHash;

describe("FrostkeyVault", function () {
  this.timeout(900_000);
  let eng, sdk, factory, vault, v, data, relayer, alice, token, chainId;

  const intent = async (to, value, dataHex) => ({
    chainId, vault: await vault.getAddress(), nonce: await vault.nonce(), policyVersion: await vault.policyVersion(),
    to, value, data: dataHex,
  });
  const signed = async (to, value, dataHex, keys = v) => eng.signIntent(keys, await intent(to, value, dataHex)).signature;
  const keyData = (keys) => { const { A, B } = sdk.precompute(keys.mlPublicKey); return { A: ethers.hexlify(A), B: ethers.hexlify(B) }; };

  before(async () => {
    eng = await import(ENGINE);
    sdk = await import("../sdk/mldsa65.mjs");
    [relayer, alice] = await ethers.getSigners();
    chainId = Number((await ethers.provider.getNetwork()).chainId);
    const ml = await (await ethers.getContractFactory("MLDSA65Verifier")).deploy();
    const slh = await (await ethers.getContractFactory("SLHDSA128sVerifier")).deploy();
    factory = await (await ethers.getContractFactory("FrostkeyFactory")).deploy(await ml.getAddress(), await slh.getAddress());
    token = await (await ethers.getContractFactory("TestToken")).deploy();
    v = await eng.deriveVault(PHRASE, "");
    data = keyData(v);
  });

  it("predicts the vault address, creates it in one transaction and pins its keys", async () => {
    const dA = await factory.dataAddress(data.A), dB = await factory.dataAddress(data.B);
    const recovery = ethers.hexlify(v.slhPublicKey);
    const predicted = await factory.predict(dA, dB, v.mlCommitment, recovery, ZERO_SALT);
    await relayer.sendTransaction({ to: predicted, value: ethers.parseEther("1") }); // funded before it exists
    const tx = await factory.createWithKey(data.A, data.B, v.mlCommitment, recovery, ZERO_SALT);
    const r = await tx.wait();
    console.log("      createWithKey gas", r.gasUsed.toString());
    vault = await ethers.getContractAt("FrostkeyVault", predicted);
    expect(await vault.pkHash()).to.equal(v.mlCommitment);
    expect(await vault.recoveryKey()).to.equal(recovery);
    expect(await vault.policyVersion()).to.equal(1n);
    expect(await ethers.provider.getBalance(predicted)).to.equal(ethers.parseEther("1"));
    // creating again returns the same vault, initialize is closed
    await factory.createWithKey(data.A, data.B, v.mlCommitment, recovery, ZERO_SALT);
    await expect(vault.initialize(dA, dB, ethers.ZeroHash, ethers.ZeroHash)).to.be.revertedWithCustomError(vault, "AlreadyInitialized");
    const impl = await ethers.getContractAt("FrostkeyVault", await factory.implementation());
    await expect(impl.initialize(dA, dB, ethers.ZeroHash, ethers.ZeroHash)).to.be.revertedWithCustomError(impl, "AlreadyInitialized");
  });

  it("computes the same intent digest as the browser engine", async () => {
    const i = await intent(alice.address, 5n, "0x1234");
    expect(await vault.intentDigest(alice.address, 5n, "0x1234")).to.equal(eng.intentDigest(i));
  });

  it("sends ETH with an ML-DSA-65 signature from the engine, submitted by any wallet", async () => {
    const amount = ethers.parseEther("0.25");
    const sig = await signed(alice.address, amount, "0x");
    const before = await ethers.provider.getBalance(alice.address);
    const r = await (await vault.connect(relayer).execute(alice.address, amount, "0x", sig)).wait();
    console.log("      execute (ETH) gas", r.gasUsed.toString());
    expect(await ethers.provider.getBalance(alice.address)).to.equal(before + amount);
    expect(await vault.nonce()).to.equal(1n);
  });

  it("moves an ERC-20 with the same flow", async () => {
    await token.mint(await vault.getAddress(), 1_000_000n);
    const call = token.interface.encodeFunctionData("transfer", [alice.address, 400_000n]);
    await vault.execute(await token.getAddress(), 0n, call, await signed(await token.getAddress(), 0n, call));
    expect(await token.balanceOf(alice.address)).to.equal(400_000n);
  });

  it("rejects replay, a changed field, a tampered byte, another key and another context", async () => {
    const amount = 1n;
    const sig = await signed(alice.address, amount, "0x");
    await vault.execute(alice.address, amount, "0x", sig);
    await expect(vault.execute(alice.address, amount, "0x", sig)).to.be.revertedWithCustomError(vault, "BadSignature"); // replay
    const fresh = await signed(alice.address, amount, "0x");
    await expect(vault.execute(alice.address, amount + 1n, "0x", fresh)).to.be.revertedWithCustomError(vault, "BadSignature");
    await expect(vault.execute(relayer.address, amount, "0x", fresh)).to.be.revertedWithCustomError(vault, "BadSignature");
    await expect(vault.execute(alice.address, amount, "0x00", fresh)).to.be.revertedWithCustomError(vault, "BadSignature");
    const bad = ethers.getBytes(fresh); bad[500] ^= 1;
    await expect(vault.execute(alice.address, amount, "0x", bad)).to.be.revertedWithCustomError(vault, "BadSignature");
    const other = await eng.deriveVault(PHRASE, "duress"); // the 25th word is a different key
    await expect(vault.execute(alice.address, amount, "0x", await signed(alice.address, amount, "0x", other))).to.be.revertedWithCustomError(vault, "BadSignature");
    const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa.js");
    const digest = await vault.intentDigest(alice.address, amount, "0x");
    const noCtx = ml_dsa65.sign(ethers.getBytes(digest), v.mlSecretKey);
    await expect(vault.execute(alice.address, amount, "0x", noCtx)).to.be.revertedWithCustomError(vault, "BadSignature");
    await expect(vault.execute(alice.address, amount, "0x", "0x")).to.be.revertedWithCustomError(vault, "BadSignature");
    await vault.execute(alice.address, amount, "0x", fresh); // the untouched signature still works
  });

  it("a failed call reverts the whole transaction and does not use the nonce", async () => {
    const n = await vault.nonce();
    const call = token.interface.encodeFunctionData("transfer", [alice.address, 10n ** 18n]); // more than it holds
    await expect(vault.execute(await token.getAddress(), 0n, call, await signed(await token.getAddress(), 0n, call)))
      .to.be.revertedWithCustomError(vault, "CallFailed");
    expect(await vault.nonce()).to.equal(n);
  });

  it("blocks re-entry from the called contract", async () => {
    const re = await (await ethers.getContractFactory("Reenter")).deploy();
    const sigInner = await signed(alice.address, 1n, "0x"); // signed for the current nonce, replayed from inside
    await re.arm(vault.interface.encodeFunctionData("execute", [alice.address, 1n, "0x", sigInner]));
    await vault.execute(await re.getAddress(), 1n, "0x", await signed(await re.getAddress(), 1n, "0x"));
    expect(await re.reverted()).to.equal(true);
  });

  it("admin functions only run through a signed execute()", async () => {
    await expect(vault.setRecoveryKey(ethers.ZeroHash)).to.be.revertedWithCustomError(vault, "OnlySelf");
    await expect(vault.setPrimaryKey(alice.address, alice.address, ethers.ZeroHash)).to.be.revertedWithCustomError(vault, "OnlySelf");
  });

  it("the primary key can move the vault to a new key; old signatures stop working", async () => {
    const pending = await signed(alice.address, 1n, "0x");
    const next = await eng.deriveVault(PHRASE, "rotated");
    const nd = keyData(next);
    await factory.storeData(nd.A); await factory.storeData(nd.B);
    const dA = await factory.dataAddress(nd.A), dB = await factory.dataAddress(nd.B);
    const call = vault.interface.encodeFunctionData("setPrimaryKey", [dA, dB, next.mlCommitment]);
    const self = await vault.getAddress();
    await vault.execute(self, 0n, call, await signed(self, 0n, call));
    expect(await vault.pkHash()).to.equal(next.mlCommitment);
    await expect(vault.execute(alice.address, 1n, "0x", pending)).to.be.revertedWithCustomError(vault, "BadSignature");
    await vault.execute(alice.address, 1n, "0x", await signed(alice.address, 1n, "0x", next));
    v = next; // the rest of the suite signs with the new key
  });

  it("the SLH-DSA recovery key replaces the primary key at once (engine signRotation)", async () => {
    const original = await eng.deriveVault(PHRASE, ""); // the recovery key is still the original phrase's
    const fresh = await eng.deriveVault(PHRASE, "after-recovery");
    const fd = keyData(fresh);
    await factory.storeData(fd.A); await factory.storeData(fd.B);
    const dA = await factory.dataAddress(fd.A), dB = await factory.dataAddress(fd.B);
    const commitment = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["bytes32", "address", "address"], [fresh.mlCommitment, dA, dB]));
    const self = await vault.getAddress();
    const rot = eng.signRotation(original, self, commitment, await vault.policyVersion());
    expect(rot.digest).to.equal(await vault.rotationDigest(dA, dB, fresh.mlCommitment));
    // signRotation returns the digest and size; re-sign to get the bytes for the transaction
    const { slh_dsa_sha2_128s } = await import("@noble/post-quantum/slh-dsa.js");
    const sig = slh_dsa_sha2_128s.sign(ethers.getBytes(rot.digest), original.slhSecretKey);
    // wrong data addresses are not covered by the signature -> rejected
    await expect(vault.rotateWithRecovery(dB, dA, fresh.mlCommitment, sig)).to.be.revertedWithCustomError(vault, "BadSignature");
    const r = await (await vault.rotateWithRecovery(dA, dB, fresh.mlCommitment, sig)).wait();
    console.log("      rotateWithRecovery gas", r.gasUsed.toString());
    expect(await vault.pkHash()).to.equal(fresh.mlCommitment);
    await expect(vault.rotateWithRecovery(dA, dB, fresh.mlCommitment, sig)).to.be.revertedWithCustomError(vault, "BadSignature"); // replay
    await vault.execute(alice.address, 1n, "0x", await signed(alice.address, 1n, "0x", fresh));
  });

  it("receives ETH, ERC-721 and ERC-1155 safe transfers", async () => {
    expect(await vault.supportsInterface("0x150b7a02")).to.equal(true);
    expect(await vault.onERC721Received.staticCall(alice.address, alice.address, 1n, "0x")).to.equal("0x150b7a02");
    expect(await vault.onERC1155Received.staticCall(alice.address, alice.address, 1n, 1n, "0x")).to.equal("0xf23a6e61");
  });
});
