// Vault UI end to end on a fork that contains the live factory. Usage: cd chain && FORK=1 npx hardhat node --port 8546,
// mine a block (hardhat_mine), set "rpc" in lib/chain/deploy-4663.json to http://127.0.0.1:8546, run the site on :3011,
// then node chain/scripts/e2e-app.mjs. Restore deploy-4663.json afterwards (git checkout) so the fork RPC never ships.
// On-chain flow against a fork of Robinhood Chain that contains the real mainnet factory 0x37B1…1219.
const { chromium } = await import(process.env.PW || "playwright");
const RPC = "http://127.0.0.1:8546", SITE = "http://127.0.0.1:3011";
const rpc = async (method, params = []) => (await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result;
const [acct] = await rpc("eth_accounts");
const rnd = () => "0x" + [...crypto.getRandomValues(new Uint8Array(20))].map((x) => x.toString(16).padStart(2, "0")).join("");
const R1 = rnd(), R2 = rnd();
const res = []; const ok = (c, m) => { res.push([!!c, m]); console.log((c ? "PASS " : "FAIL ") + m); };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1360, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(([RPC, acct]) => {
  window.__mode = "ok"; window.__chain = "0x1";
  window.ethereum = { isMetaMask: true, request: async ({ method, params }) => {
    if (window.__mode === "busy" && method === "eth_requestAccounts") throw { code: -32002, message: "Request already pending" };
    if (window.__mode === "reject" && (method === "eth_requestAccounts" || method === "eth_sendTransaction")) throw { code: 4001, message: "User rejected the request." };
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [acct];
    if (method === "eth_chainId") return window.__chain;
    if (method === "wallet_switchEthereumChain") { window.__chain = params[0].chainId; return null; }
    if (method === "wallet_addEthereumChain") return null;
    const r = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || [] }) })).json();
    if (r.error) throw new Error(r.error.message); return r.result;
  }, on() {}, removeListener() {} };
}, [RPC, acct]);
await p.goto(SITE + "/app", { waitUntil: "networkidle" });
await p.getByRole("button", { name: /^Generate$/ }).click();
await p.getByRole("button", { name: /Derive post-quantum keys/ }).click();
await p.getByText("VAULT FINGERPRINT").waitFor({ timeout: 60000 });
const conn = p.getByRole("button", { name: /Connect a wallet for gas/ });
await p.evaluate(() => { window.__mode = "busy"; }); await conn.click(); await p.waitForTimeout(500);
ok(/already has a request open/.test(await p.locator(".onchain .eng-alert.bad").textContent()), "pending wallet request -> clear message");
await p.evaluate(() => { window.__mode = "reject"; }); await conn.click(); await p.waitForTimeout(500);
ok(/rejected in your wallet/.test(await p.locator(".onchain .eng-alert.bad").textContent()), "rejected connect -> clear message");
await p.evaluate(() => { window.__mode = "ok"; }); await conn.click();
await p.getByText(/VAULT ADDRESS/).waitFor({ timeout: 60000 });
ok(await p.evaluate(() => window.__chain) === "0x1237", "wallet on Ethereum is switched to Robinhood Chain");
const V = await p.inputValue("#vaultaddr");
ok(await p.getByText("NOT CREATED YET").isVisible() && /^0x[0-9a-fA-F]{40}$/.test(V), "predicted vault " + V);
await p.evaluate(() => { window.__mode = "reject"; }); await p.getByRole("button", { name: /Create vault/ }).click(); await p.waitForTimeout(800);
ok(/rejected in your wallet/.test(await p.locator(".onchain .eng-alert.bad").textContent()), "rejected create -> clear message, nothing created");
await p.evaluate(() => { window.__mode = "ok"; });
await p.getByRole("button", { name: /Create vault/ }).click();
await p.getByText("VAULT CREATED").waitFor({ timeout: 120000 });
ok((await rpc("eth_getCode", [V, "latest"])).length > 10, "vault created through the real mainnet factory (on fork)");
ok(await p.getByText(/The vault is empty/).isVisible(), "empty vault hint shown");
ok(await p.getByRole("button", { name: "Max" }).isDisabled(), "Max disabled while empty");
await rpc("eth_sendTransaction", [{ from: acct, to: V, value: "0x" + (10n ** 16n).toString(16) }]); // deposit from outside the page
await p.getByText("0.01 ETH").waitFor({ timeout: 20000 }); ok(true, "balance updates on its own after an outside deposit");
await p.fill("#sendto", "0x123"); await p.fill("input.amt", "0.001"); await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
ok(await p.getByText("Recipient is not a valid address.").isVisible(), "bad recipient rejected before signing");
await p.fill("#sendto", R1); await p.fill("input.amt", "5"); await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
ok(await p.getByText(/The vault holds 0.01 ETH/).isVisible(), "amount above balance rejected");
await p.fill("input.amt", "0,004"); await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
await p.getByText(/SENT 0.004 ETH/).waitFor({ timeout: 120000 });
ok(BigInt(await rpc("eth_getBalance", [R1, "latest"])) === 4n * 10n ** 15n, "send 0.004 (comma decimal) arrived");
ok(await p.getByText(/nonce 1 · policy/).isVisible(), "nonce 1 shown");
// offline signer now uses the live nonce
await p.getByRole("button", { name: "USDG transfer" }).click(); await p.getByRole("button", { name: /^Sign with ML-DSA-65$/ }).click();
ok(await p.getByText(/nonce 1 and policy v1 read from Robinhood Chain/).isVisible(), "offline signer shows live nonce 1");
const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /Export/ }).click()]);
const j = JSON.parse(await (await import("node:fs")).promises.readFile(await dl.path(), "utf8")); ok(j.nonce === "1" && j.vault.toLowerCase() === V.toLowerCase(), "exported intent carries vault + nonce 1");
await p.fill("#sendto", R2); await p.getByRole("button", { name: "Max" }).click(); ok(await p.inputValue("input.amt") === "0.006", "Max fills full balance 0.006");
await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click(); await p.getByText(/SENT 0.006 ETH/).waitFor({ timeout: 120000 });
ok(BigInt(await rpc("eth_getBalance", [V, "latest"])) === 0n && BigInt(await rpc("eth_getBalance", [R2, "latest"])) === 6n * 10n ** 15n, "Max withdrawal emptied the vault");
await p.getByRole("button", { name: "Refresh vault state" }).click(); await p.waitForTimeout(800); ok(await p.getByText(/nonce 2 · policy/).isVisible(), "refresh button works, nonce 2");

ok(errs.length === 0, "no page errors " + errs.join(" | "));
await b.close();
const f = res.filter((r) => !r[0]); console.log(`\n${res.length - f.length}/${res.length} passed`); f.forEach((x) => console.log(" FAIL " + x[1]));
