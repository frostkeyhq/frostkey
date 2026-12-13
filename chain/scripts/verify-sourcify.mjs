// node scripts/verify-sourcify.mjs ../lib/chain/deploy-4663.json : publishes the factory and vault source on Sourcify.
import { readFileSync, readdirSync } from "node:fs";
const dep = JSON.parse(readFileSync(process.argv[2], "utf8"));
const all = readdirSync("artifacts/build-info").map((f) => JSON.parse(readFileSync("artifacts/build-info/" + f, "utf8")));
const API = "https://sourcify.dev/server";
async function verify(address, id, creationTx) {
  const [file, name] = id.split(":");
  const b = all.filter((x) => x.output.contracts[file]?.[name]).pop();
  if (!b) throw new Error("run `npx hardhat compile` first");
  const body = { stdJsonInput: b.input, compilerVersion: b.solcLongVersion, contractIdentifier: id, ...(creationTx ? { creationTransactionHash: creationTx } : {}) };
  const r = await fetch(`${API}/v2/verify/${dep.chainId}/${address}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (r.status === 409) return console.log(id, "already verified");
  if (!j.verificationId) return console.log(id, "error", r.status, JSON.stringify(j).slice(0, 300));
  for (let i = 0; i < 40; i++) {
    await new Promise((ok) => setTimeout(ok, 3000));
    const s = await (await fetch(`${API}/v2/verify/${j.verificationId}`)).json();
    if (s.isJobCompleted) return console.log(id, s.contract?.match || s.contract?.runtimeMatch || "", s.error ? "error: " + JSON.stringify(s.error).slice(0, 300) : "verified", `https://repo.sourcify.dev/${dep.chainId}/${address}`);
  }
  console.log(id, "still pending; check https://sourcify.dev");
}
await verify(dep.factory, "contracts/FrostkeyFactory.sol:FrostkeyFactory", dep.deployTx);
await verify(dep.implementation, "contracts/FrostkeyVault.sol:FrostkeyVault", dep.deployTx);
