// Read-only functional audit of the site: pages, APIs, every button and link, scanner, decoder, keys, wallet error paths.
// Usage: SITE=https://frostkey.org node scripts/audit-site.mjs   (needs playwright; no transaction is sent)
// Full functional audit of the live site. Read-only: no transaction is sent.
const { chromium } = await import(process.env.PW || "playwright");
const SITE = process.env.SITE || "https://frostkey.org", RPC = "https://rpc.mainnet.chain.robinhood.com";
const res = []; const ok = (c, m) => { res.push([!!c, m]); console.log((c ? "PASS " : "FAIL ") + m); };
const get = async (u, o) => { try { const r = await fetch(u, { redirect: "follow", ...o }); return r; } catch (e) { return { status: 0, ok: false, text: async () => String(e), headers: new Headers() }; } };

// ---------- HTTP / API ----------
for (const [p, code] of [["/", 200], ["/app", 200], ["/robots.txt", 200], ["/sitemap.xml", 200], ["/opengraph-image", 200], ["/twitter-image", 200], ["/icon.svg", 200], ["/nope-404", 404]]) {
  const r = await get(SITE + p); ok(r.status === code, `GET ${p} -> ${r.status}`);
}
const tok = await (await get(SITE + "/api/token")).json(); ok(tok.symbol === "FROST" && "ca" in tok, `/api/token returns state (live=${tok.live}, ca=${tok.ca})`);
const st = await get(SITE + "/api/studio/status"); ok(st.status === 401 || st.status === 403, `/api/studio/status protected without key -> ${st.status}`);
const stp = await get(SITE + "/api/studio/token", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }); ok(stp.status === 401 || stp.status === 403 || stp.status === 405, `/api/studio/token write protected -> ${stp.status}`);
const sEvm = await (await get(SITE + "/api/scan?address=0x1FFe30911654033A5bb61bb14b5496423EA66796")).json();
ok(sEvm.verdict === "exposed" && sEvm.chains?.length === 4 && sEvm.chains.every((c) => c.ok), `scan EVM deployer -> ${sEvm.verdict}, chains ok ${sEvm.chains?.filter((c) => c.ok).length}/4`);
const sCon = await (await get(SITE + "/api/scan?address=0x37B122dC60C548da2B06224E65897C14833B1219")).json(); ok(sCon.verdict === "contract", `scan factory -> ${sCon.verdict}`);
const sFresh = await (await get(SITE + "/api/scan?address=0x" + "1234567890abcdef".repeat(2) + "12345678")).json(); ok(sFresh.verdict === "not-seen", `scan unused address -> ${sFresh.verdict}`);
const sBtc = await (await get(SITE + "/api/scan?address=bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh")).json(); ok(sBtc.type === "btc" && sBtc.verdict !== "unknown", `scan BTC -> ${sBtc.verdict} via ${sBtc.source}`);
const sBad = await get(SITE + "/api/scan?address=hello"); ok(sBad.status === 400, `scan invalid -> ${sBad.status}`);

// ---------- landing page ----------
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/status of 400/.test(m.text())) errs.push("console: " + m.text()); });
const bad = []; p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(SITE) && !r.url().includes("notanaddress")) bad.push(r.status() + " " + r.url()); });
await p.goto(SITE, { waitUntil: "networkidle" });
const hrefs = await p.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
for (const h of [...new Set(hrefs.filter((h) => h.startsWith("#")))]) ok(h === "#" || await p.$(h) !== null, `anchor ${h} has a target`);
const ext = [...new Set(hrefs.filter((h) => /^https?:/.test(h)))];
for (const h of ext) { const r = await get(h, { headers: { "user-agent": "Mozilla/5.0" } }); ok(r.status < 400 || r.status === 403, `link ${h} -> ${r.status}`); }
const media = await p.$$eval("img[src],video[poster],source[src]", (els) => els.map((e) => e.getAttribute("src") || e.getAttribute("poster")));
let mbad = []; for (const m of [...new Set(media)]) { const r = await get(new URL(m, SITE).href, { method: "HEAD" }); if (r.status >= 400) mbad.push(m + " " + r.status); }
ok(mbad.length === 0, `all ${new Set(media).size} images/videos load ${mbad.join(", ")}`);
ok(await p.getByText("Live on Robinhood Chain", { exact: true }).isVisible(), "hero shows live status");
ok(await p.locator(".capill").first().textContent().then((t) => /Coming soon|0x/.test(t)), "CA pill renders");
// video viewer
await p.locator("button.shot.vid").first().click(); ok(await p.locator(".viewer").isVisible(), "demo viewer opens");
await p.keyboard.press("Escape"); ok(!(await p.locator(".viewer").isVisible()), "viewer closes with Escape");
await p.locator("button.shot.vid").nth(1).click(); await p.locator(".viewer button[aria-label=Close]").click(); ok(!(await p.locator(".viewer").isVisible()), "viewer closes with X");
// scanner on landing
await p.fill("#scan #address", "0x1FFe30911654033A5bb61bb14b5496423EA66796"); await p.press("#scan #address", "Enter");
await p.locator("#scan .scan-result").waitFor({ timeout: 30000 }); ok(await p.locator("#scan").getByText("PUBLIC KEY EXPOSED").isVisible(), "landing scanner: Enter key scans, verdict shown");
await p.fill("#scan #address", "notanaddress"); await p.locator("#scan .scan-input button").click(); await p.locator("#scan .eng-alert.bad").waitFor({ timeout: 15000 }); ok(true, "landing scanner: invalid address shows error");
// decoder on landing
for (const s of ["USDG transfer", "Unlimited approve", "NFT drainer"]) { await p.locator("#decode").getByRole("button", { name: s }).click(); const f = await p.locator("#decode .eng-finding").count(); const fn = await p.locator("#decode .decoded-label").textContent().catch(() => ""); ok(f > 0 && fn, `decoder sample "${s}" -> ${fn.trim()}, ${f} findings`); }
await p.fill("#decode #ddata", "0xdeadbeef"); ok(await p.locator("#decode .eng-finding").count() > 0, "decoder: unknown selector handled");
await p.fill("#decode #ddata", "zzz"); await p.waitForTimeout(300); ok(errs.length === 0 && await p.locator("#decode").isVisible(), "decoder: garbage input does not crash");
// mobile
const m = await ctx.newPage(); await m.setViewportSize({ width: 390, height: 844 }); await m.goto(SITE, { waitUntil: "networkidle" });
const ov = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(ov <= 1, `mobile: no horizontal overflow (${ov}px)`);
await m.goto(SITE + "/app", { waitUntil: "networkidle" }); const ov2 = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(ov2 <= 1, `mobile /app: no horizontal overflow (${ov2}px)`);
await m.close();

// ---------- /app ----------
const a = await ctx.newPage(); a.on("pageerror", (e) => errs.push("app: " + e.message));
await a.goto(SITE + "/app", { waitUntil: "networkidle" });
await a.getByRole("button", { name: /^Generate$/ }).click();
ok(await a.locator(".word-grid > div").count() === 24 && await a.getByText("checksum valid").isVisible(), "Generate: 24 words, checksum valid");
const phrase = await a.locator("textarea.eng-textarea").first().inputValue();
await a.getByRole("button", { name: "Toggle phrase visibility" }).click(); const masked = await a.locator("textarea.eng-textarea").first().inputValue();
ok(!/[a-z]/.test(masked) && await a.locator(".word-grid").count() === 0, "phrase hide toggle masks words"); await a.getByRole("button", { name: "Toggle phrase visibility" }).click();
await a.fill("textarea.eng-textarea >> nth=0", phrase.split(" ").slice(0, 23).join(" ") + " abandon"); ok(await a.getByText(/not a valid BIP-39|checksum valid/).isVisible(), "edited phrase re-validated");
ok(await a.getByRole("button", { name: /Derive post-quantum keys/ }).isDisabled() === !(await a.getByText("checksum valid").isVisible()), "Derive disabled for invalid phrase");
await a.fill("textarea.eng-textarea >> nth=0", phrase);
const t0 = Date.now(); await a.getByRole("button", { name: /Derive post-quantum keys/ }).click(); await a.getByText("VAULT FINGERPRINT").waitFor({ timeout: 60000 });
const fp1 = await a.locator(".eng-fp b").textContent(); ok(/^[0-9A-F]{8}$/.test(fp1), `derive -> fingerprint ${fp1} in ${Date.now() - t0} ms`);
await a.fill("#pass25", "duress"); await a.getByRole("button", { name: /Derive post-quantum keys/ }).click(); await a.getByText("VAULT FINGERPRINT").waitFor();
const fp2 = await a.locator(".eng-fp b").textContent(); ok(fp2 !== fp1 && await a.getByText("25th word set").isVisible(), `25th word -> different vault ${fp2}`);
await a.fill("#pass25", ""); await a.getByRole("button", { name: /Derive post-quantum keys/ }).click(); await a.getByText("VAULT FINGERPRINT").waitFor();
ok(await a.locator(".eng-fp b").textContent() === fp1, "same phrase -> same fingerprint (deterministic)");
await a.getByRole("button", { name: /^Sign with ML-DSA-65/ }).first().click(); ok(await a.getByText("Set a valid 'to' address").isVisible(), "sign without decoder target -> clear error");
await a.getByRole("button", { name: "USDG transfer" }).click(); await a.getByRole("button", { name: /^Sign with ML-DSA-65/ }).first().click();
ok(await a.getByText(/SIGNED · VERIFIED LOCALLY/).isVisible() && await a.getByText("3,309 B signature").isVisible(), "sign -> verified, 3,309 B");
const [dl] = await Promise.all([a.waitForEvent("download"), a.getByRole("button", { name: /Export/ }).click()]);
const j = JSON.parse(await (await import("node:fs")).promises.readFile(await dl.path(), "utf8"));
ok(j.algorithm === "ML-DSA-65" && j.signature?.length > 6000 && j.publicKey?.length === 3906, `export JSON ${dl.suggestedFilename()}`);
await a.getByRole("button", { name: "Test SLH-DSA recovery" }).click(); await a.getByText(/SLH-DSA ROTATION SIGNATURE · VERIFIED/).waitFor({ timeout: 60000 }); ok(true, "SLH-DSA recovery signature verified");
// on-chain panel without a wallet
await a.evaluate(() => { delete window.ethereum; });
await a.getByRole("button", { name: /Connect a wallet for gas/ }).click(); ok(await a.getByText(/No browser wallet found/).isVisible(), "connect without wallet -> clear message");
await a.getByRole("button", { name: /Wipe/ }).click(); ok(await a.getByText("VAULT FINGERPRINT").count() === 0 && (await a.locator("textarea.eng-textarea").first().inputValue()) === "", "Wipe clears phrase and keys");
await a.getByRole("tab", { name: "Exposure scanner" }).click(); await a.fill("#address", "0x1FFe30911654033A5bb61bb14b5496423EA66796"); await a.keyboard.press("Enter");
await a.locator(".scan-result").waitFor({ timeout: 30000 }); ok(await a.getByText("PUBLIC KEY EXPOSED").isVisible(), "/app scanner tab works");
await a.getByRole("tab", { name: "Vault + decoder" }).click(); ok(await a.getByText("Offline post-quantum vault").isVisible(), "tab switch back");

// on-chain panel, read-only against mainnet with a wallet that rejects every write
const w = await ctx.newPage(); w.on("pageerror", (e) => errs.push("wallet: " + e.message));
await w.addInitScript((RPC) => { window.__reject = false; window.ethereum = { isMetaMask: true, request: async ({ method, params }) => {
  if (method === "eth_requestAccounts") { if (window.__reject) throw { code: 4001, message: "User rejected the request." }; return ["0x000000000000000000000000000000000000dEaD"]; }
  if (method === "eth_accounts") return ["0x000000000000000000000000000000000000dEaD"];
  if (method.startsWith("wallet_")) return null;
  if (method === "eth_sendTransaction") throw { code: 4001, message: "User rejected the request." };
  const r = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || [] }) })).json(); if (r.error) throw r.error; return r.result; }, on() {}, removeListener() {} }; }, RPC);
await w.goto(SITE + "/app", { waitUntil: "networkidle" });
await w.getByRole("button", { name: /^Generate$/ }).click(); await w.getByRole("button", { name: /Derive post-quantum keys/ }).click(); await w.getByText("VAULT FINGERPRINT").waitFor({ timeout: 60000 });
await w.evaluate(() => { window.__reject = true; }); await w.getByRole("button", { name: /Connect a wallet for gas/ }).click(); await w.waitForTimeout(800);
const rejMsg = await w.locator(".onchain .eng-alert.bad").textContent().catch(() => ""); ok(/reject|cancel/i.test(rejMsg), `wallet rejection message is clear: "${rejMsg.trim()}"`);
await w.evaluate(() => { window.__reject = false; }); await w.getByRole("button", { name: /Connect a wallet for gas/ }).click();
await w.getByText(/VAULT ADDRESS/).waitFor({ timeout: 60000 }); ok(await w.getByText("NOT CREATED YET").isVisible(), "mainnet: fresh vault predicted, not created");
ok(/^0x[0-9a-fA-F]{40}$/.test(await w.inputValue("#vaultaddr")), "mainnet: vault address filled in signer");
await w.getByRole("button", { name: /Create vault/ }).click(); await w.waitForTimeout(1500);
const cMsg = await w.locator(".onchain .eng-alert.bad").textContent().catch(() => ""); ok(/reject|cancel/i.test(cMsg), `create rejected in wallet -> clear message: "${cMsg.trim()}"`);
ok(errs.length === 0, "no page or console errors " + errs.join(" | "));
ok(bad.length === 0, "no failed same-site requests " + bad.join(", "));
await b.close();
const f = res.filter((r) => !r[0]); console.log(`\n${res.length - f.length}/${res.length} passed`); if (f.length) { console.log("FAILED:"); f.forEach((x) => console.log(" - " + x[1])); }
