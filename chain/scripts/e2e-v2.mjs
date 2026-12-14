// Frostkey v2 end to end on a fork of Robinhood Chain (real factory, real verifiers, real $FROST):
// dry run, token send, key rotation by the ML-DSA-65 key and by the SLH-DSA recovery key, open-by-address, explorer, batch scan.
// Setup as in e2e-app.mjs (fork on :8546, rpc in deploy-4663.json pointed at it, site on :3011, .data/token.json with the CA).
const { chromium } = await import(process.env.PW || "playwright");
const RPC = "http://127.0.0.1:8546", SITE = "http://127.0.0.1:3011";
const FROST = "0xf3eC046cB7AbBf109762B2f87D502548998eA428", DEAD = "0x000000000000000000000000000000000000dEaD";
const rpc = async (method, params = []) => { const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (j.error) throw new Error(j.error.message); return j.result; };
const call = (to, data) => rpc("eth_call", [{ to, data }, "latest"]);
const pad = (a) => a.toLowerCase().replace("0x", "").padStart(64, "0");
const [acct] = await rpc("eth_accounts");
const rnd = () => "0x" + [...crypto.getRandomValues(new Uint8Array(20))].map((x) => x.toString(16).padStart(2, "0")).join("");
const R1 = rnd(), R2 = rnd();
const res = []; const ok = (c, m) => { res.push([!!c, m]); console.log((c ? "PASS " : "FAIL ") + m); };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1360, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(([RPC, acct]) => {
  window.__chain = "0x1237";
  window.ethereum = { isMetaMask: true, request: async ({ method, params }) => {
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [acct];
    if (method === "eth_chainId") return window.__chain;
    if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") return null;
    const r = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || [] }) })).json();
    if (r.error) throw new Error(r.error.message); return r.result;
  }, on() {}, removeListener() {} };
}, [RPC, acct]);
const T = 240000;

await p.goto(SITE + "/app", { waitUntil: "networkidle" });
ok(await p.getByRole("tab", { name: "Batch scan" }).isVisible() && await p.getByRole("link", { name: "Vault explorer" }).isVisible(), "v2 tabs: batch scan + vault explorer link");
await p.getByRole("button", { name: /^Generate$/ }).click();
const P1 = await p.locator("textarea").first().inputValue();
await p.getByRole("button", { name: /Derive post-quantum keys/ }).click();
await p.getByText("VAULT FINGERPRINT").waitFor({ timeout: 60000 });
await p.getByRole("button", { name: /Connect a wallet for gas/ }).click();
await p.getByText(/VAULT ADDRESS/).waitFor({ timeout: 60000 });
const V = await p.inputValue("#vaultaddr");
await p.getByRole("button", { name: /Create vault/ }).click();
await p.getByText("VAULT CREATED").waitFor({ timeout: T });
await rpc("eth_sendTransaction", [{ from: acct, to: V, value: "0x" + (2n * 10n ** 16n).toString(16) }]);
await p.getByText("0.02 ETH").waitFor({ timeout: 30000 });

// dry run before every send
await p.fill("#sendto", R1); await p.fill("input.amt", "0.001");
await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
await p.getByText(/SENT 0.001 ETH/).waitFor({ timeout: T });
ok(await p.getByText(/Dry run passed: the verifier on chain accepted the ML-DSA-65 signature for nonce 0/).isVisible(), "dry run shown before the ETH send");
ok(BigInt(await rpc("eth_getBalance", [R1, "latest"])) === 10n ** 15n, "0.001 ETH arrived");

// $FROST from the vault: fund it from the dead address on the fork
await rpc("hardhat_impersonateAccount", [DEAD]); await rpc("hardhat_setBalance", [DEAD, "0x56BC75E2D63100000"]);
await rpc("eth_sendTransaction", [{ from: DEAD, to: FROST, data: "0xa9059cbb" + pad(V) + (1000n * 10n ** 18n).toString(16).padStart(64, "0") }]);
await p.getByRole("button", { name: "Load" }).click();
await p.getByText(/FROST in the vault: 1000/).waitFor({ timeout: 30000 }); ok(true, "$FROST pre-filled and balance read (1000)");
await p.getByLabel("Token recipient").fill(R2); await p.getByLabel("Token amount").fill("250");
await p.getByRole("button", { name: /Sign and send FROST/ }).click();
await p.getByText(/SENT 250 FROST/).waitFor({ timeout: T });
ok(BigInt(await call(FROST, "0x70a08231" + pad(R2))) === 250n * 10n ** 18n, "250 FROST arrived at the recipient");
await p.getByText(/FROST in the vault: 750/).waitFor({ timeout: 30000 }); ok(true, "vault token balance refreshed to 750");

// rotation signed by the current ML-DSA-65 key
const pkBefore = await call(V, "0x3dea5476");
await p.getByRole("button", { name: "Generate new phrase" }).click();
const P2 = await p.getByLabel("New phrase").inputValue();
ok(P2.split(" ").length === 24 && P2 !== P1, "new phrase generated for rotation");
await p.getByRole("button", { name: /Rotate keys/ }).click();
await p.getByText(/now answers only to the new phrase/).waitFor({ timeout: 600000 });
ok(await p.getByText("PRIMARY KEY ROTATED (SIGNED BY THE OLD ML-DSA-65 KEY)").isVisible() && await p.getByText("RECOVERY KEY MOVED TO THE NEW PHRASE").isVisible(), "rotation steps confirmed on chain");
const pkAfter = await call(V, "0x3dea5476"); ok(pkAfter !== pkBefore, "vault pkHash changed on chain");

// the new phrase opens the same vault by address and signs
await p.getByRole("button", { name: /Wipe/ }).first().click().catch(() => {});
const main = p.locator("textarea").first(); await main.fill(P2);
await p.getByRole("button", { name: /Derive post-quantum keys/ }).click();
await p.getByText("VAULT FINGERPRINT").waitFor({ timeout: 60000 });
await p.getByRole("button", { name: /Connect a wallet for gas/ }).click().catch(() => {});
await p.getByLabel("Vault address to open").waitFor({ timeout: 60000 });
await p.getByLabel("Vault address to open").fill(V); await p.getByRole("button", { name: /^Open$/ }).click();
await p.getByText(/Opened by address/).waitFor({ timeout: 60000 });
ok(await p.getByText("0.019 ETH").isVisible(), "same vault, same funds after rotation");
await p.fill("#sendto", R1); await p.fill("input.amt", "0.002");
await p.getByRole("button", { name: /Sign with ML-DSA-65 and send/ }).click();
await p.getByText(/SENT 0.002 ETH/).waitFor({ timeout: T });
ok(BigInt(await rpc("eth_getBalance", [R1, "latest"])) === 3n * 10n ** 15n, "new phrase moves funds from the rotated vault");

// rotation signed by the SLH-DSA recovery key
await p.getByRole("button", { name: "Generate new phrase" }).click();
await p.getByText("SLH-DSA recovery key", { exact: false }).last().click();
await p.getByRole("button", { name: /Rotate keys/ }).click();
await p.getByText(/now answers only to the new phrase/).waitFor({ timeout: 600000 });
ok(await p.getByText(/Dry run passed|PRIMARY KEY REPLACED BY THE SLH-DSA RECOVERY KEY/).first().isVisible(), "recovery-key rotation confirmed on chain");

// explorer reads the whole history (server reads the fork RPC)
const ex = await (await fetch(`${SITE}/api/vault/${V}`)).json();
const kinds = ex.events.map((e) => e.kind);
ok(ex.isFrostkey && ex.policyVersion === "5", "explorer: Frostkey vault, policy v5 after 4 key changes (got " + ex.policyVersion + ")");
ok(ex.events.some((e) => e.kind === "PrimaryKeyChanged" && e.detail.byRecovery === true) && ex.events.some((e) => e.kind === "PrimaryKeyChanged" && e.detail.byRecovery === false), "explorer: both rotation kinds in history");
ok(kinds.filter((k) => k === "Executed").length >= 5 && kinds.includes("Initialized") && kinds.includes("Received"), "explorer: executed, created, received events");
ok(ex.frost && Number(ex.frost.balance) === 750, "explorer: $FROST balance 750");
const page = await b.newPage(); await page.goto(`${SITE}/vault/${V}`, { waitUntil: "networkidle" });
ok(await page.getByText("by SLH-DSA recovery key").first().isVisible() && await page.getByText("Primary key rotated").first().isVisible(), "explorer page renders the rotations");

ok(errs.length === 0, "no page errors " + errs.join(" | "));
await b.close();
const f = res.filter((r) => !r[0]); console.log(`\n${res.length - f.length}/${res.length} passed`); f.forEach((x) => console.log(" FAIL " + x[1]));
