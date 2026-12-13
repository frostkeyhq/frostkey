// E2E: /app on the dev server, a fork of Robinhood Chain on :8546, an injected wallet that only forwards to the node.
// Usage: start a fork node (cd chain && FORK=1 npx hardhat node --port 8546), deploy the factory to it
// (npx hardhat run scripts/deploy.js --network local), run the site, then: PW=<path to playwright/index.mjs> node scripts/e2e-app.mjs
// Restore lib/chain/deploy-4663.json afterwards (git checkout) so the fork address never ships.
const { chromium } = await import(process.env.PW || "playwright");
const RPC = "http://127.0.0.1:8546", SITE = process.env.SITE || "http://127.0.0.1:3011";
const rpc = async (method, params = []) => (await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result;
const [acct] = await rpc("eth_accounts");
const RECIP = "0x" + [...crypto.getRandomValues(new Uint8Array(20))].map((x) => x.toString(16).padStart(2, "0")).join("");
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1360, height: 1000 } });
const errors = []; p.on("pageerror", (e) => errors.push(e.message));
await p.addInitScript(([RPC, acct]) => {
  window.ethereum = { isMetaMask: true, request: async ({ method, params }) => {
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [acct];
    if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") return null;
    const r = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || [] }) })).json();
    if (r.error) throw new Error(r.error.message); return r.result;
  }, on() {}, removeListener() {} };
}, [RPC, acct]);
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
await p.goto(SITE + "/app"); await p.waitForTimeout(1500);
await p.getByRole("button", { name: /Generate/ }).first().click();
await p.getByRole("button", { name: /Derive post-quantum keys/ }).click();
await p.getByText("VAULT FINGERPRINT").waitFor({ timeout: 60000 });
await p.getByRole("button", { name: /Connect a wallet for gas/ }).click();
await p.getByText(/VAULT ADDRESS/).waitFor({ timeout: 60000 });
ok(await p.getByText("NOT CREATED YET").isVisible(), "predicted address shown before creation");
const vaultAddr = await p.inputValue("#vaultaddr");
ok(/^0x[0-9a-fA-F]{40}$/.test(vaultAddr) && !/^0x0+$/.test(vaultAddr), "vault address filled into the signing form: " + vaultAddr);
await rpc("eth_sendTransaction", [{ from: acct, to: vaultAddr, value: "0x" + (10n ** 17n).toString(16) }]); // fund before creation
await p.getByRole("button", { name: /Create vault/ }).click();
await p.getByText("VAULT CREATED").waitFor({ timeout: 120000 });
ok((await rpc("eth_getCode", [vaultAddr, "latest"])).length > 10, "vault deployed on the fork");
await p.getByText(/DEPLOYED/).first().waitFor();
await p.fill("#sendto", RECIP); await p.fill("input.amt", "0.01");
await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
await p.getByText(/SENT 0.01 ETH/).waitFor({ timeout: 120000 });
ok(BigInt(await rpc("eth_getBalance", [RECIP, "latest"])) === 10n ** 16n, "recipient received 0.01 ETH via ML-DSA-65 signed execute");
ok(BigInt(await rpc("eth_getBalance", [vaultAddr, "latest"])) === 9n * 10n ** 16n, "vault balance is 0.09 ETH");
await p.fill("#sendto", RECIP); await p.fill("input.amt", "0.02");
await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
await p.getByText(/SENT 0.02 ETH/).waitFor({ timeout: 120000 });
ok(BigInt(await rpc("eth_getBalance", [RECIP, "latest"])) === 3n * 10n ** 16n, "second send uses the next nonce");
ok(await p.getByText("nonce 2").isVisible(), "UI shows nonce 2");
ok(errors.length === 0, "no page errors " + errors.join(" | "));
await b.close();
